// Shared by the real LangGraph worker and the local contract smoke.
export async function runClaim(job, api, execute, { heartbeatMs = 1000 } = {}) {
  const controller = new AbortController();
  const send = (path, data = {}) => api(path, { id: job.id, lease: job.lease, ...data });
  let heartbeatBusy = false;
  const heartbeat = async () => {
    const state = await send('/worker/heartbeat');
    if (state.status !== 'running') { controller.abort(); throw Error('claim-stopped'); }
  };
  const check = async () => { controller.signal.throwIfAborted(); await heartbeat(); controller.signal.throwIfAborted(); };
  const timer = setInterval(async () => {
    if (heartbeatBusy) return;
    heartbeatBusy = true;
    try { await heartbeat(); } catch { controller.abort(); } finally { heartbeatBusy = false; }
  }, heartbeatMs);
  try {
    const context = {
      signal: controller.signal,
      check,
      async action(event, fn) {
        await check();
        const { actionId } = await send('/worker/event', { event });
        // No await between the final local cancellation check and starting fn.
        controller.signal.throwIfAborted();
        try { return await fn(); }
        finally { await send('/worker/action-done', { actionId }); }
      },
      async inference(request) {
        await check();
        return send('/worker/inference', { request });
      },
    };
    await check();
    const result = await execute(context);
    await check();
    await send('/worker/complete', result);
  } catch {
    // A cancellation only becomes cancelled after the execution has unwound.
    // Stale/restarted claims cannot overwrite needs_review or another result.
    try {
      const state = await send('/worker/heartbeat');
      if (state.status === 'cancel_requested') await send('/worker/cancelled');
      else if (state.status === 'running') await send('/worker/complete', { error: true });
    } catch { /* Broker unavailable/claim expired: operator review, never replay. */ }
  } finally { clearInterval(timer); controller.abort(); }
}
