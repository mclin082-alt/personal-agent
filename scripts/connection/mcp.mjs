import { SafeError } from './core.mjs';
import { MCP } from './luckin.mjs';

// Coordinates copied from the official public docs example, never user location.
export const SHOP_ARGS = Object.freeze({ longitude: 116.392435, latitude: 39.982376 });

export function businessData(result) {
  if (result?.isError) throw new SafeError('只读查询未通过');
  const structured = result?.structuredContent;
  if (structured && typeof structured === 'object') return structured;
  const items = result?.content?.filter(c => c.type === 'text');
  if (items?.length !== 1 || items[0].text.length > 1048576) throw new SafeError('只读响应格式待核查');
  try { return JSON.parse(items[0].text); } catch { throw new SafeError('只读响应格式待核查'); }
}

export async function shopRead(send, tools) {
  const tool = tools.find(t => t.name === 'queryShopList');
  const schema = tool?.inputSchema;
  if (schema?.type !== 'object' || !['longitude', 'latitude'].every(k => schema.properties?.[k]?.type === 'number') ||
      schema.required?.some(k => !Object.hasOwn(SHOP_ARGS, k))) throw new SafeError('门店工具参数发生变化，停止调用');
  const result = await send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'queryShopList', arguments: SHOP_ARGS } });
  const body = businessData(result);
  if (body?.code !== 0 || body.success !== true || !Array.isArray(body.data) || !body.data.length ||
      !body.data.every(row => Number.isSafeInteger(row.deptId) && typeof row.deptName === 'string')) throw new SafeError('门店业务查询未通过');
  // Never return raw response, names, addresses or account-related fields.
  return { business_read: 'shop_query_passed', shop_count: body.data.length, account_ownership: 'not_verified' };
}

// The transport never returns remote error text or request data.
export function mcpTransport(token, signal) {
let session;
      const send = async (body, notification = false) => {
        const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${token}` };
        if (session) { headers['Mcp-Session-Id'] = session; headers['MCP-Protocol-Version'] = '2025-03-26'; }
        const response = await fetch(MCP, { method: 'POST', headers, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) });
        if (!response.ok) { const error = new SafeError('MCP 检查失败'); error.httpStatus = response.status; throw error; }
        session = response.headers.get('mcp-session-id') ?? session;
        if (notification) { await response.body?.cancel(); return; }
        const reader = response.body.getReader(), decoder = new TextDecoder();
        let text = '';
        try {
          while (text.length < 1048576) {
            const { value, done } = await reader.read();
            if (done) break;
            text += decoder.decode(value, { stream: true });
            try {
              const candidates = response.headers.get('content-type')?.includes('text/event-stream')
                ? text.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()) : [text];
              for (const candidate of candidates) {
                let data; try { data = JSON.parse(candidate); } catch { continue; }
                if (data.id === body.id) { if (data.error) throw new SafeError('MCP 检查失败'); return data.result; }
              }
            } catch (e) { if (e instanceof SafeError) throw e; }
          }
          throw new SafeError('MCP 响应不受支持');
        } finally { await reader.cancel().catch(() => {}); }
      };

  return { send, dispose() { token = null; } };
}
