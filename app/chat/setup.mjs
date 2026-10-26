// Local, short-lived operator setup. Secrets go directly from the user's form
// into the private config; never inspect the populated page or log requests.
import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, lstatSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = process.env.CHAT_SETUP_ENV || fileURLToPath(new URL('./.env', import.meta.url));
if (!lstatSync(path).isFile() || lstatSync(path).isSymbolicLink()) throw new Error('Run prepare.mjs first');
const port = Number(process.env.CHAT_SETUP_PORT || 3090);
if (!Number.isSafeInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid setup port');
const origin = `http://localhost:${port}`;
const csrf = randomBytes(32).toString('hex');
const cookie = randomBytes(32).toString('hex');
const nonce = randomBytes(18).toString('base64');
const page = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Personal Agent · 千问配置</title>
<style>body{font:17px system-ui;max-width:600px;margin:40px auto;padding:24px;color:#18302a;background:#f6f8f6}label{display:block;margin:24px 0 8px}input{box-sizing:border-box;width:100%;padding:12px;font:inherit}button{margin-top:24px;padding:12px 20px;font:inherit}small,p{line-height:1.7}details{margin-top:24px}#status{padding:12px 0;color:#a22;white-space:pre-line}</style>
<h1 id="heading">连接千问</h1><p>北京地域的接口和模型已填好。<strong>你只需粘贴百炼 API key。</strong></p><small>key 直接保存在当前电脑的私有配置。点保存不会调用模型。</small>
<form id="setup" method="post" action="/save" autocomplete="off"><input type="hidden" name="csrf" value="${csrf}">
<label for="key">API key</label><input id="key" name="key" type="password" autocomplete="off" placeholder="粘贴百炼的 API key" required>
<details><summary>其他地域或模型：展开修改</summary><label for="base">接口地址（北京已填好）</label><input id="base" name="base" value="https://dashscope.aliyuncs.com/compatible-mode/v1" required><label for="model">模型名称</label><input id="model" name="model" value="qwen-plus" required></details>
<button type="submit">安全保存</button></form><p id="status" role="status" aria-live="polite"></p>
<script nonce="${nonce}">
const form=document.getElementById('setup'), status=document.getElementById('status');
form.addEventListener('submit',async event=>{
 event.preventDefault(); const button=form.querySelector('button'); button.disabled=true; status.textContent='正在保存…';
 try {
  const response=await fetch('/save',{method:'POST',body:new URLSearchParams(new FormData(form)),credentials:'same-origin'});
  const result=await response.json(); status.textContent=result.message;
  if(result.ok){document.getElementById('heading').textContent='已安全保存';form.reset();form.remove();status.style.color='#18302a';}
 } catch {status.textContent='本机配置服务暂时无法连接，请回到聊天告诉我。';}
 finally {button.disabled=false;}
});
</script></html>`;
const equal = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
function reply(res, status, body, json = false) {
  res.writeHead(status, {
    'Content-Type': json ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
    'Referrer-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; connect-src 'self'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
  });
  res.end(json ? JSON.stringify(body) : body);
}
const result = (res, code, message, ok = false) => reply(res, code, { ok, message }, true);
let saved = false;
const server = createServer(async (req, res) => {
  if (req.headers.host !== `localhost:${port}` || saved) return reply(res, 403, '入口不可用');
  if (req.method === 'GET' && req.url === '/') {
    res.setHeader('Set-Cookie', `setup=${cookie}; HttpOnly; SameSite=Strict; Path=/`);
    return reply(res, 200, page);
  }
  if (req.method === 'GET' && req.url === '/save') { res.writeHead(303, { Location: '/' }); return res.end(); }
  if (req.method !== 'POST' || req.url !== '/save') return reply(res, 404, 'Not found');
  if (req.headers.origin !== origin || !(req.headers.cookie ?? '').split('; ').includes(`setup=${cookie}`) || !req.headers['content-type']?.startsWith('application/x-www-form-urlencoded')) return result(res, 403, '页面会话已失效。请刷新配置页后再保存。');
  try {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (Buffer.byteLength(body) > 8192) return result(res, 413, '输入过长，请只粘贴 API key 本身。');
    }
    const form = new URLSearchParams(body);
    if (!equal(form.get('csrf') ?? '', csrf)) return result(res, 403, '页面已更新，请刷新后重新保存。');
    const base = (form.get('base') ?? '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
    let url;
    try { url = new URL(base); } catch { return result(res, 400, '接口地址格式不正确。北京地域可保持默认地址。'); }
    const model = (form.get('model') ?? '').trim();
    const key = (form.get('key') ?? '').trim();
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash || !url.hostname.endsWith('.aliyuncs.com') || url.pathname !== '/compatible-mode/v1') return result(res, 400, '接口地址不正确。请使用默认北京地址，或百炼提供的 OpenAI 兼容地址。');
    if (!/^[\w.:-]+$/.test(model)) return result(res, 400, '模型名称格式不正确，可先保持 qwen-plus。');
    if (!/^[\w.-]{16,}$/.test(key)) return result(res, 400, 'API key 格式不正确。请只复制 key 本身，不要包含引号、Bearer 前缀或整段配置。');
    const config = Object.fromEntries(readFileSync(path, 'utf8').trim().split('\n').map(line => line.split(/=(.*)/s).slice(0, 2)));
    Object.assign(config, { MODEL_BASE_URL: base, MODEL_NAME: model, MODEL_API_KEY: key });
    writeFileSync(`${path}.pending`, Object.entries(config).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', { mode: 0o600, flag: 'wx' });
    renameSync(`${path}.pending`, path);
    saved = true;
    result(res, 200, '已保存到本机私有配置。可以关闭此页，回到聊天回复“已配置”。本次没有调用模型。', true);
    console.log('Qwen configuration saved; values withheld.');
    server.close();
  } catch {
    result(res, 400, '配置文件未能写入。请回到聊天告诉我，我来处理；无需发送 key。');
  }
});
server.requestTimeout = 15000;
server.headersTimeout = 10000;
server.listen(port, '127.0.0.1', () => console.log(`Private operator setup ready at ${origin} (expires in 30 minutes).`));
const timer = setTimeout(() => server.close(), 30 * 60 * 1000);
timer.unref();
