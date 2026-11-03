'use strict';
const $ = id => document.getElementById(id);
let invite = new URLSearchParams(location.hash.slice(1)).get('invite');
// Invitation material never goes into a query string, localStorage, or history.
if (location.hash) history.replaceState(null, '', '/');
let me = null, conversation = null, sending = false, poll = null;
function notice(message = '') { $('notice').textContent = message; }
async function api(path, data) {
  const response = await fetch(path, {method: data === undefined ? 'GET' : 'POST',
    credentials: 'same-origin', headers: {'Content-Type': 'application/json',
      ...(me ? {'X-CSRF-Token': me.csrf} : {})},
    ...(data === undefined ? {} : {body: JSON.stringify(data)})});
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && me) signedOut();
    throw new Error(result.error || '请求未完成，请稍后查看。');
  }
  return result;
}
function signedOut() {
  clearTimeout(poll); me = null; conversation = null;
  $('messages').replaceChildren(); $('conversations').replaceChildren();
  $('auth').hidden = false; $('workspace').hidden = true;
}
function bubble(text, kind) {
  const node = document.createElement('div');
  node.className = 'bubble ' + kind; node.textContent = text;
  $('messages').append(node);
}
function renderTurns(turns) {
  $('messages').replaceChildren();
  for (const turn of turns) {
    bubble(turn.content, 'user');
    if (turn.reply) bubble(turn.reply, 'assistant');
    if (turn.state === 'running') bubble('正在处理。离开页面后可回来查看。', 'status');
    if (turn.state === 'needs_review') bubble('这条请求的执行结果待核查，已暂停后续提交。请联系邀请人核查，避免重复执行。', 'status');
  }
  if (!turns.length) {
    const empty = document.createElement('p'); empty.className = 'empty';
    empty.textContent = '从一件小事开始。说说你想做什么。'; $('messages').append(empty);
  }
  $('messages').scrollTop = $('messages').scrollHeight;
  const pending = turns.some(t => ['running', 'needs_review'].includes(t.state));
  $('send').disabled = sending || pending;
  if (turns.some(t => t.state === 'running')) poll = setTimeout(() => loadConversation().catch(e => notice(e.message)), 2000);
}
async function loadConversation() {
  clearTimeout(poll);
  if (!conversation) { renderTurns([]); return; }
  const selected = conversation;
  const result = await api('/api/conversations/' + selected);
  if (selected === conversation) renderTurns(result.items);
}
async function loadHistory() {
  const result = await api('/api/conversations');
  $('conversations').replaceChildren();
  result.items.forEach((item, index) => {
    const button = document.createElement('button');
    button.textContent = `对话 ${result.items.length - index} · ${new Date(item.created * 1000).toLocaleDateString()}`;
    button.className = item.id === conversation ? 'active' : '';
    button.onclick = async () => {
      conversation = item.id; notice();
      try { await loadHistory(); await loadConversation(); } catch (e) { notice(e.message); }
    };
    $('conversations').append(button);
  });
  return result.items;
}
async function enter() {
  me = await api('/api/me'); invite = null;
  $('password').value = ''; $('display-name').textContent = me.username;
  $('connection-description').textContent = me.connection.message;
  $('connect').disabled = me.connection.status === 'setup_required';
  $('connect').textContent = me.connection.status === 'connected' ? '断开连接' :
    (me.connection.status === 'setup_required' ? '连接入口准备中' : '连接 Google Calendar');
  $('calendar-query').hidden = me.connection.status !== 'connected';
  $('auth').hidden = true; $('workspace').hidden = false; notice();
  const items = await loadHistory();
  conversation = items[0]?.id || null;
  await loadHistory(); await loadConversation();
}
if (invite) {
  $('auth-title').textContent = '开启你的个人空间。';
  $('auth-description').textContent = '设置自己的账号，之后可在这里登录。';
  $('auth-submit').textContent = '创建账号并进入';
  $('password').autocomplete = 'new-password'; $('password').minLength = 12;
  $('password-hint').hidden = false;
}
$('auth-form').onsubmit = async event => {
  event.preventDefault(); notice(); $('auth-submit').disabled = true;
  try {
    const data = {username: $('username').value, password: $('password').value};
    await api(invite ? '/api/activate' : '/api/login', invite ? {...data, invite} : data);
    await enter();
  } catch (e) { notice(e.message); }
  finally { $('auth-submit').disabled = false; }
};
$('logout').onclick = async () => {
  try { await api('/api/logout', {}); signedOut(); location.reload(); }
  catch (e) { notice(e.message); }
};
$('connect').onclick = async () => {
  try {
    if (me.connection.status === 'connected') {
      await api('/api/calendar/disconnect', {}); $('calendar-result').textContent = ''; await enter();
    } else {
      const result = await api('/api/calendar/connect', {});
      location.assign(result.url);
    }
  } catch (e) { notice(e.message); }
};
$('calendar-query').onclick = async () => {
  $('calendar-query').disabled = true;
  try {
    const result = await api('/api/calendar/query', {});
    $('calendar-result').textContent = `已读取 ${result.calendar_count} 个日历${result.has_more ? '（还有下一页）' : ''}，只读访问。`;
  } catch (e) { notice(e.message); }
  finally { $('calendar-query').disabled = false; }
};
$('new-chat').onclick = async () => {
  try {
    conversation = (await api('/api/conversations', {})).id;
    notice(); await loadHistory(); await loadConversation(); $('message').focus();
  } catch (e) { notice(e.message); }
};
$('chat-form').onsubmit = async event => {
  event.preventDefault(); if (sending) return;
  const text = $('message').value.trim(); if (!text) return;
  sending = true; $('send').disabled = true; $('send-state').textContent = '正在处理…'; notice();
  try {
    if (!conversation) { conversation = (await api('/api/conversations', {})).id; await loadHistory(); }
    const target = conversation;
    bubble(text, 'user'); $('message').value = '';
    const response = await api('/api/chat', {conversation: target, text, request_id: crypto.randomUUID()});
    if (response.state === 'needs_review') notice('执行结果待核查。请勿重复发送同一请求。');
  } catch (e) { notice(e.message + ' 请查看原对话状态后再继续。'); }
  finally {
    sending = false; $('send-state').textContent = 'Enter 换行，点击发送';
    try { if (me) await loadConversation(); } catch (e) { notice(e.message); }
  }
};
if (!invite) enter().catch(error => { if (error.message !== '请先登录。') notice(error.message); });
