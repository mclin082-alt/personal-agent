const connect = document.getElementById('connect');
const disconnect = document.getElementById('disconnect');
const status = document.getElementById('status');
const checks = document.getElementById('checks');
let connectionId = sessionStorage.getItem('connection_id'), timer;
async function api(path, method = 'GET') {
  const r = await fetch(path, { method, ...(method === 'POST' ? { headers: { 'Content-Type': 'application/json' }, body: '{}' } : {}) });
  const result = await r.json();
  if (!r.ok) throw new Error(result.error || '操作未完成');
  return result;
}
function render(result) {
  status.textContent = result.message;
  connect.disabled = ['waiting_login', 'checking', 'connected'].includes(result.state);
  disconnect.disabled = ['failed', 'disconnected'].includes(result.state);
  checks.textContent = result.checks ? `MCP initialize：通过\n工具清单：${result.checks.tool_count} 项\n会员账号归属：待验证\n真实业务只读调用：${result.checks.business_read === 'shop_query_passed' ? '门店查询通过' : '未通过真实验证'}` : '';
  clearTimeout(timer);
  if (['waiting_login', 'checking'].includes(result.state)) timer = setTimeout(refresh, 1500);
}
async function refresh() {
  if (!connectionId) return;
  try { render(await api(`/api/connections/${connectionId}`)); }
  catch (e) { status.textContent = e.message; connect.disabled = false; disconnect.disabled = true; }
}
connect.onclick = async () => {
  connect.disabled = true;
  try { const r = await api('/api/connections', 'POST'); connectionId = r.connection_id; sessionStorage.setItem('connection_id', connectionId); render(r); }
  catch (e) { status.textContent = e.message; connect.disabled = false; }
};
disconnect.onclick = async () => {
  disconnect.disabled = true;
  try { render(await api(`/api/connections/${connectionId}/disconnect`, 'POST')); }
  catch (e) { status.textContent = e.message; disconnect.disabled = false; }
};
void refresh();

void api('/api/environment').then(env => { document.getElementById('remote').hidden = !env.remote; }).catch(() => {});
