import type { Logger } from 'pino';
import type { Channels } from './service.ts';
import type { ChannelsSystemRepo } from './system-repo.ts';

/**
 * Worker side of the WeChat channel: one receive loop per live connection (architecture §6).
 * Every few seconds the list of live connections is read again; new ones get a loop, ended ones
 * lose theirs. Run in exactly one worker process: two would poll the same connection twice.
 */
export interface ChannelManager {
  stop(): Promise<void>;
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve();
    const t = setTimeout(resolve, ms);
    const onAbort = () => {
      clearTimeout(t);
      resolve();
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });

export function startChannelManager(opts: {
  channels: Channels;
  systemRepo: ChannelsSystemRepo;
  log: Pick<Logger, 'info' | 'warn' | 'error'>;
  refreshMs?: number;
  retryMs?: number;
  /** A poll normally waits on WeChat for half a minute; one that returns at once is slowed to this. */
  minIntervalMs?: number;
}): ChannelManager {
  const minIntervalMs = opts.minIntervalMs ?? 500;
  const refreshMs = opts.refreshMs ?? 10_000;
  const retryMs = opts.retryMs ?? 2_000;
  const loops = new Map<string, { abort: AbortController; done: Promise<void> }>();
  const stopAll = new AbortController();

  async function run(conn: { id: string; userId: string }, signal: AbortSignal): Promise<void> {
    let failures = 0;
    while (!signal.aborted) {
      let outcome: 'continue' | 'stop' | 'error';
      const started = Date.now();
      try {
        outcome = await opts.channels.receiveOnce(conn, signal);
      } catch (err) {
        opts.log.error(
          { userId: conn.userId, err: { message: (err as Error).message } },
          'wechat loop error',
        );
        outcome = 'error';
      }
      if (outcome === 'stop') return;
      if (outcome === 'continue') {
        failures = 0;
        const spent = Date.now() - started;
        if (spent < minIntervalMs) await sleep(minIntervalMs - spent, signal);
        continue;
      }
      failures += 1;
      // Back off after repeated failures so a WeChat outage is not hammered.
      await sleep(failures >= 3 ? retryMs * 15 : retryMs, signal);
    }
  }

  async function refresh(): Promise<void> {
    const live = await opts.systemRepo.liveConnections();
    const ids = new Set(live.map((c) => c.id));
    for (const [id, loop] of loops) if (!ids.has(id)) loop.abort.abort();
    for (const conn of live) {
      if (loops.has(conn.id)) continue;
      const abort = new AbortController();
      const done = run(conn, AbortSignal.any([abort.signal, stopAll.signal])).finally(() => {
        loops.delete(conn.id);
      });
      loops.set(conn.id, { abort, done });
    }
  }

  const ticking = (async () => {
    while (!stopAll.signal.aborted) {
      await refresh().catch((err) =>
        opts.log.error({ err: { message: (err as Error).message } }, 'wechat connection list failed'),
      );
      await sleep(refreshMs, stopAll.signal);
    }
  })();

  return {
    async stop() {
      stopAll.abort();
      await ticking;
      await Promise.all([...loops.values()].map((l) => l.done));
    },
  };
}
