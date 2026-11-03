// Container smoke only: loaded via --import. Never mounted by production Compose.
const original = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (!String(url).startsWith('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions')) return original(url, options);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, 200);
    options.signal?.addEventListener('abort', () => { clearTimeout(timer); reject(Error('aborted')); }, { once: true });
  });
  const request = JSON.parse(options.body);
  const outputs = request.messages.filter(m => m.role === 'tool').length;
  const calls = [
    { name: 'read_dataset', arguments: '{}' },
    { name: 'calculate_total', arguments: JSON.stringify({ items: [{ price: 12, quantity: 3 }, { price: 7, quantity: 2 }] }) },
    { name: 'write_report', arguments: JSON.stringify({ content: '# 合成报告\n\n12 × 3 + 7 × 2 = 50 CNY。' }) },
  ];
  const message = outputs < 3
    ? { role: 'assistant', content: null, tool_calls: [{ id: 'call_' + outputs, type: 'function', function: calls[outputs] }] }
    : { role: 'assistant', content: '工具已生成 50 CNY 合成报告。' };
  return new Response(JSON.stringify({ id: 'mock-' + outputs, object: 'chat.completion', created: 1, model: 'synthetic', choices: [{ index: 0, message, finish_reason: outputs < 3 ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
