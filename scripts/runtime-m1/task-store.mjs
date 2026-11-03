// Single broker, durable state. A crash leaves the lock in place: an operator
// must stop all brokers before removing it. Never automatically steal a lock.
import { mkdirSync, readFileSync, existsSync, openSync, writeFileSync, fsyncSync,
  closeSync, renameSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';

export class ContractError extends Error {
  constructor(status, code) { super(code); this.status = status; }
}
const fail = (status, code) => { throw new ContractError(status, code); };
const active = j => ['running', 'cancel_requested'].includes(j.status);

export class TaskStore {
  constructor(path, { leaseMs = 30000, maxTasks = 3 } = {}) {
    this.path = path; this.leaseMs = leaseMs; this.maxTasks = maxTasks;
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    this.lock = path + '.lock';
    mkdirSync(this.lock, { mode: 0o700 });
    try {
      this.db = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { calls: 0, jobs: [] };
      if (!Array.isArray(this.db.jobs) || !Number.isInteger(this.db.calls)) throw Error('Invalid state');
      // An unfinished action can have an unknown result. Preserve evidence;
      // do not put it back into the executable queue.
      for (const j of this.db.jobs) if (active(j)) {
        j.status = 'needs_review'; j.error = 'broker-restarted';
        j.events.push('needs_review'); delete j.lease;
      }
      this.persist(this.db);
    } catch (e) { this.close(); throw e; }
  }
  close() { if (this.lock) { rmSync(this.lock, { recursive: true }); this.lock = null; } }
  persist(db) {
    let fd;
    try {
      fd = openSync(this.path + '.tmp', 'w', 0o600);
      writeFileSync(fd, JSON.stringify(db)); fsyncSync(fd); closeSync(fd); fd = undefined;
      renameSync(this.path + '.tmp', this.path);
      fd = openSync(dirname(this.path), 'r'); fsyncSync(fd);
    } catch {
      // A rename/fsync failure may have an unknown commit result. Stop this
      // writer immediately instead of acknowledging or accepting more writes.
      process.exit(70);
    } finally { if (fd !== undefined) closeSync(fd); }
  }
  change(fn) {
    const draft = structuredClone(this.db);
    const result = fn(draft);
    this.persist(draft); this.db = draft;
    return structuredClone(result);
  }
  expire() {
    if (!this.db.jobs.some(j => active(j) && j.leaseUntil <= Date.now())) return;
    this.change(db => { for (const j of db.jobs) if (active(j) && j.leaseUntil <= Date.now()) {
      j.status = 'needs_review'; j.error = 'worker-lease-expired';
      j.events.push('needs_review'); delete j.lease;
    } });
  }
  get(owner, id) { this.expire(); return structuredClone(this.db.jobs.find(j => j.owner === owner && j.id === id) ?? null); }
  list(owner) { this.expire(); return structuredClone(this.db.jobs.filter(j => j.owner === owner)); }
  submit(owner, key, prompt) {
    const hash = createHash('sha256').update(prompt).digest('hex');
    return this.change(db => {
      const old = db.jobs.find(j => j.owner === owner && j.requestKey === key);
      if (old) { if (old.requestHash !== hash) fail(409, 'idempotency-conflict'); return old; }
      if (db.jobs.length >= this.maxTasks) fail(429, 'demo-task-budget');
      const j = { id: randomUUID(), owner, requestKey: key, requestHash: hash, prompt,
        status: 'queued', events: ['queued'], calls: 0, createdAt: new Date().toISOString() };
      db.jobs.push(j); return j;
    });
  }
  claim() {
    this.expire();
    if (this.db.jobs.some(active) || !this.db.jobs.some(j => j.status === 'queued')) return null;
    return this.change(db => {
      if (db.jobs.some(active)) return null;
      const j = db.jobs.find(j => j.status === 'queued');
      if (!j) return null;
      j.status = 'running'; j.lease = randomUUID(); j.leaseUntil = Date.now() + this.leaseMs;
      j.events.push('running'); return j;
    });
  }
  worker(id, lease, fn, { cancelling = false } = {}) {
    this.expire();
    return this.change(db => {
      const j = db.jobs.find(j => j.id === id);
      if (!j || !lease || j.lease !== lease || !active(j)) fail(409, 'stale-claim');
      if (!cancelling && j.status !== 'running') fail(409, 'cancel-requested');
      return fn(j, db);
    });
  }
  cancel(owner, id) {
    this.expire();
    return this.change(db => {
      const j = db.jobs.find(j => j.owner === owner && j.id === id);
      if (!j) fail(404, 'not-found');
      if (j.status === 'queued' || j.status === 'running') {
        j.status = j.status === 'queued' ? 'cancelled' : 'cancel_requested'; j.events.push(j.status);
      }
      return j;
    });
  }
}
