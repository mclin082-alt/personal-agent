import { randomBytes, randomUUID, createCipheriv, createDecipheriv } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, unlink, chmod } from 'node:fs/promises';
import { join } from 'node:path';

export class SafeError extends Error {}
export const deny = () => { throw new SafeError('请求未获授权'); };

// This development vault is for the local preflight only. Key and ciphertext
// have different files, but the same OS user can read both. No production KMS claim.
export class Vault {
  constructor(directory) { this.directory = directory; }
  async init() {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    await chmod(this.directory, 0o700);
    const path = join(this.directory, 'vault.key');
    try { await writeFile(path, randomBytes(32), { flag: 'wx', mode: 0o600 }); }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
    this.key = await readFile(path);
    if (this.key.length !== 32) throw new SafeError('本地密钥异常');
  }
  path(id) {
    if (!/^[a-f0-9-]{36}$/.test(id)) deny();
    return join(this.directory, `${id}.json`);
  }
  async put(owner, id, token) {
    if (!token || token.length > 16384 || /[\r\n]/.test(token)) throw new SafeError('凭证格式不受支持');
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from(`${owner}:${id}`));
    const data = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
    const record = { owner, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') };
    const path = this.path(id), temp = `${path}.${randomUUID()}.tmp`;
    await writeFile(temp, JSON.stringify(record), { flag: 'wx', mode: 0o600 });
    await rename(temp, path);
  }
  async get(owner, id) {
    let record;
    try { record = JSON.parse(await readFile(this.path(id), 'utf8')); }
    catch { deny(); }
    if (record.owner !== owner) deny();
    try {
      const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(record.iv, 'base64'));
      decipher.setAAD(Buffer.from(`${owner}:${id}`));
      decipher.setAuthTag(Buffer.from(record.tag, 'base64'));
      return Buffer.concat([decipher.update(Buffer.from(record.data, 'base64')), decipher.final()]).toString('utf8');
    } catch { deny(); }
  }
  async remove(owner, id) { await this.get(owner, id); await unlink(this.path(id)); }
}

export class Connections {
  constructor(vault, adapter) { this.vault = vault; this.adapter = adapter; this.records = new Map(); }
  owned(owner, id) {
    const r = this.records.get(id);
    if (!r || r.owner !== owner) deny();
    return r;
  }
  status(owner, id) {
    const r = this.owned(owner, id);
    return { connection_id: id, state: r.state, message: r.message, checks: r.checks ?? null };
  }
  begin(owner) {
    if ([...this.records.values()].some(r => r.owner === owner && ['waiting_login', 'checking', 'connected'].includes(r.state))) {
      throw new SafeError('已有连接进行中');
    }
    const id = randomUUID();
    const r = { id, owner, state: 'waiting_login', message: '请在独立的瑞幸窗口完成官方登录。无需复制 Token。', controller: new AbortController() };
    this.records.set(id, r);
    r.done = this.run(r);
    return this.status(owner, id);
  }
  async run(r) {
    try {
      let token = await this.adapter.login(r.controller.signal);
      if (r.controller.signal.aborted) return;
      await this.vault.put(r.owner, r.id, token);
      token = null;
      if (r.controller.signal.aborted) { await this.vault.remove(r.owner, r.id); return; }
      r.state = 'checking'; r.message = '官方浏览器已关闭，正在检查 MCP 连接。';
      r.checks = await this.adapter.check(await this.vault.get(r.owner, r.id), r.controller.signal);
      if (!r.controller.signal.aborted) {
        r.state = 'connected';
        r.message = '凭证已安全接收，MCP 协议检查完成。账号归属与手机体验仍待验证。';
      }
    } catch {
      // Never forward browser/MCP errors: they may embed request data or tokens.
      if (!r.controller.signal.aborted) {
        r.state = 'failed'; r.message = '连接未完成。已关闭官方窗口并清理本地凭证，可重新连接。';
        try { await this.vault.remove(r.owner, r.id); } catch {}
      }
    }
  }
  async disconnect(owner, id) {
    const r = this.owned(owner, id);
    r.controller.abort();
    await r.done;
    try { await this.vault.remove(owner, id); } catch {}
    r.state = 'disconnected'; r.message = '本地连接已断开。官方 Token 撤销需在瑞幸控制台操作。'; r.checks = null;
    return this.status(owner, id);
  }
  async close() { await Promise.all([...this.records.values()].map(r => this.disconnect(r.owner, r.id))); }
}
