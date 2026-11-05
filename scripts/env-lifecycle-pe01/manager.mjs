#!/usr/bin/env node
// PE01-E01: a minimal per-user environment lifecycle manager.
// One Docker container + one named volume per user. Environments sleep by default.
// Timers are kept in a JSON file so they survive a restart of the manager.
// Not production code: no locking across processes, plain runc isolation (shares the kernel).
//
// Usage:
//   node manager.mjs init <user>                 create the user's volume and container, leave it asleep
//   node manager.mjs schedule <user> <+seconds> <job> [stop|pause]
//   node manager.mjs run [--for <seconds>]       fire due timers until stopped
//   node manager.mjs status
//   node manager.mjs destroy <user>
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const STATE_DIR = process.env.PE01_STATE_DIR ?? join(process.cwd(), '.pe01-state');
const TIMERS = join(STATE_DIR, 'timers.json');
const IMAGE = 'alpine:3.20';
const PREFIX = 'pa-pe01-';

// Jobs are a fixed allowlist: a timer names a job, it never carries shell text.
const JOBS = {
  remind: 'date -u +%Y-%m-%dT%H:%M:%S.%3NZ >> /data/reminders.log && wc -l < /data/reminders.log',
  count: 'wc -l < /data/reminders.log',
};

const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim();
const now = () => Date.now();
const log = (msg, extra = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), msg, ...extra }));

function assertUser(user) {
  if (!/^[a-z0-9]{1,32}$/.test(user ?? '')) throw new Error('user must be [a-z0-9]{1,32}');
  return user;
}

function loadTimers() {
  if (!existsSync(TIMERS)) return [];
  return JSON.parse(readFileSync(TIMERS, 'utf8'));
}

function saveTimers(timers) {
  mkdirSync(STATE_DIR, { recursive: true });
  const tmp = `${TIMERS}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(timers, null, 2));
  renameSync(tmp, TIMERS); // atomic replace: a crash never leaves half a file
}

export function envState(user) {
  try {
    return docker('inspect', '-f', '{{.State.Status}}', PREFIX + user); // running | paused | exited | created
  } catch {
    return 'missing';
  }
}

function init(user) {
  docker('volume', 'create', `${PREFIX}${user}-data`);
  docker(
    'create',
    '--name',
    PREFIX + user,
    '--network',
    'none',
    '--read-only',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges',
    '--memory',
    '128m',
    '--pids-limit',
    '64',
    '-v',
    `${PREFIX}${user}-data:/data`,
    IMAGE,
    'sleep',
    'infinity',
  );
  log('init', { user, state: envState(user) });
}

function wake(user) {
  const state = envState(user);
  if (state === 'paused') docker('unpause', PREFIX + user);
  else if (state === 'exited' || state === 'created') docker('start', PREFIX + user);
  else if (state !== 'running') throw new Error(`cannot wake ${user}: ${state}`);
  return state;
}

function sleepEnv(user, mode) {
  if (mode === 'pause') docker('pause', PREFIX + user);
  else docker('stop', '-t', '1', PREFIX + user);
}

function fire(timer) {
  const t0 = now();
  const before = wake(timer.user);
  const t1 = now();
  const out = docker('exec', PREFIX + timer.user, 'sh', '-c', JOBS[timer.job]);
  const t2 = now();
  sleepEnv(timer.user, timer.mode);
  const t3 = now();
  return { before, wakeMs: t1 - t0, jobMs: t2 - t1, sleepMs: t3 - t2, out };
}

function tick() {
  const timers = loadTimers();
  for (const timer of timers) {
    // A timer left "running" by a crashed manager is fired again: jobs must be idempotent or checked.
    if (!(timer.status === 'pending' || timer.status === 'running') || timer.due > now()) continue;
    timer.status = 'running';
    timer.startedAt = now();
    saveTimers(timers);
    try {
      const r = fire(timer);
      Object.assign(timer, { status: 'done', firedAt: timer.startedAt, lateMs: timer.startedAt - timer.due, ...r });
      log('fired', { id: timer.id, user: timer.user, lateMs: timer.lateMs, ...r });
    } catch (err) {
      Object.assign(timer, { status: 'failed', error: String(err.message ?? err) });
      log('failed', { id: timer.id, error: timer.error });
    }
    saveTimers(timers);
  }
}

async function run(forSeconds) {
  log('manager start', { pid: process.pid, pending: loadTimers().filter((t) => t.status !== 'done').length });
  const end = forSeconds ? now() + forSeconds * 1000 : Number.POSITIVE_INFINITY;
  while (now() < end) {
    tick();
    await new Promise((r) => setTimeout(r, 250));
  }
  log('manager stop');
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'init') init(assertUser(args[0]));
else if (cmd === 'schedule') {
  const [user, when, job, mode = 'stop'] = args;
  assertUser(user);
  if (!JOBS[job]) throw new Error(`unknown job ${job}`);
  if (!['stop', 'pause'].includes(mode)) throw new Error('mode must be stop or pause');
  const timers = loadTimers();
  const timer = { id: randomUUID(), user, job, mode, due: now() + Number(when.replace('+', '')) * 1000, status: 'pending' };
  timers.push(timer);
  saveTimers(timers);
  log('scheduled', timer);
} else if (cmd === 'run') await run(args[0] === '--for' ? Number(args[1]) : 0);
else if (cmd === 'status') console.log(JSON.stringify(loadTimers(), null, 2));
else if (cmd === 'destroy') {
  const user = assertUser(args[0]);
  docker('rm', '-f', PREFIX + user);
  docker('volume', 'rm', `${PREFIX}${user}-data`);
} else if (cmd && cmd !== '--import') {
  console.error('usage: init|schedule|run|status|destroy');
  process.exit(2);
}
