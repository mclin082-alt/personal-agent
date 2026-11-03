// Disposable local ChatUI integration fixture. Never uses existing accounts,
// cloud credentials or production Compose projects. `down` removes this fixture.
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, chmodSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const root = fileURLToPath(new URL('../../../', import.meta.url));
const marker = root + 'scripts/runtime-m1/private/l01-ui.json';
const image = 'registry.librechat.ai/librechat-ai/librechat:v0.8.8@sha256:5b706bcee1ca154a1e2987303aaeca0eb27f97919cccee4bb604226c2f8abf61';
const run = args => { const r = spawnSync('docker', args, { encoding: 'utf8', timeout: 60000, maxBuffer: 1000000 }); if (r.status !== 0) throw Error('fixture-docker-operation-failed'); return r.stdout; };
const command = process.argv[2];
if (command === 'down') {
  const meta = JSON.parse(readFileSync(marker));
  if (!meta.project.startsWith('l01-smoke-') || !meta.dir.startsWith(resolve(tmpdir()) + '/l01-ui-')) throw Error('Invalid fixture identity');
  run(['compose', '-p', meta.project, '-f', meta.dir + '/compose.json', 'down', '--volumes']);
  rmSync(meta.dir, { recursive: true }); rmSync(marker); console.log('Disposable L01 stack removed.');
} else if (command === 'up') {
  if (existsSync(marker)) throw Error('Existing L01 fixture; use down before creating another');
  const dir = mkdtempSync(resolve(tmpdir()) + '/l01-ui-'), project = 'l01-smoke-' + randomBytes(4).toString('hex');
  const meta = { dir, project, url: 'http://localhost:3089', broker: 'http://localhost:18889' };
  mkdirSync(root + 'scripts/runtime-m1/private', { recursive: true });
  writeFileSync(marker, JSON.stringify(meta), { mode: 0o600 });
  const bridge = randomBytes(24).toString('hex'), worker = randomBytes(24).toString('hex');
  for (const name of ['state', 'workspace']) { mkdirSync(dir + '/' + name); chmodSync(dir + '/' + name, 0o777); }
  writeFileSync(dir + '/model.env', 'MODEL_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1\nMODEL_NAME=synthetic\nMODEL_API_KEY=synthetic-unused\n', { mode: 0o644 });
  writeFileSync(dir + '/librechat.yaml', `version: 1.3.17\ncache: false\ninterface:\n  modelSelect: false\n  agents: false\n  parameters: false\n  webSearch: false\n  memories: false\n  runCode: false\nendpoints:\n  custom:\n    - name: L01Runtime\n      apiKey: '\${BRIDGE_TOKEN}'\n      baseURL: http://broker:8787/v1\n      headers:\n        X-M1-User: '{{LIBRECHAT_USER_ID}}'\n        Idempotency-Key: '{{LIBRECHAT_BODY_MESSAGEID}}'\n      models: { default: [l01-agent], fetch: false }\n      titleConvo: false\n      dropParams: [stream_options]\n`);
  const config = { services: {
    mongodb: { image: 'mongo:8.0.20@sha256:098862b1339f031900ca66cf8fef799e616d6324fa41b9a263f2ec899552c1ef', command: ['mongod', '--quiet', '--bind_ip_all'], tmpfs: ['/data/db', '/data/configdb'], logging: { driver: 'none' } },
    api: { image, user: '1000:1000', ports: ['127.0.0.1:3089:3080'], volumes: [dir + '/librechat.yaml:/app/librechat.yaml:ro'], tmpfs: ['/app/logs:uid=1000,gid=1000', '/app/uploads:uid=1000,gid=1000', '/app/data:uid=1000,gid=1000'], logging: { driver: 'none' }, environment: {
      HOST: '0.0.0.0', PORT: '3080', MONGO_URI: 'mongodb://mongodb:27017/l01-smoke', CONFIG_PATH: '/app/librechat.yaml', DOMAIN_CLIENT: meta.url, DOMAIN_SERVER: meta.url, ENDPOINTS: 'custom', SEARCH: 'false', RAG_API_URL: '', ALLOW_EMAIL_LOGIN: 'true', ALLOW_REGISTRATION: 'true', ALLOW_SOCIAL_LOGIN: 'false', ALLOW_SOCIAL_REGISTRATION: 'false', ALLOW_PASSWORD_RESET: 'false', SESSION_COOKIE_SECURE: 'false', DEBUG_LOGGING: 'false', DEBUG_CONSOLE: 'false', LOG_TO_FILE: 'false', CONSOLE_LOG_LEVEL: 'silent', BRIDGE_TOKEN: bridge, CREDS_KEY: randomBytes(32).toString('hex'), CREDS_IV: randomBytes(16).toString('hex'), JWT_SECRET: randomBytes(32).toString('hex'), JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
    } },
  } };
  const save = () => writeFileSync(dir + '/compose.json', JSON.stringify(config), { mode: 0o600 });
  save(); run(['compose', '-p', project, '-f', dir + '/compose.json', 'up', '-d', '--pull', 'never']);
  let ready = false;
  for (let i = 0; i < 90; i++) { try { if ((await fetch(meta.url + '/health')).ok) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 500)); }
  if (!ready) throw Error('ChatUI startup timeout; down fixture before retry');
  const user = { name: 'L01 Smoke', username: 'l01smoke', email: 'l01@example.test', password: 'L01-smoke-Only-2026!', confirm_password: 'L01-smoke-Only-2026!' };
  const registration = await fetch(meta.url + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(user) });
  if (!registration.ok) throw Error('Synthetic registration failed:' + registration.status);
  const login = await fetch(meta.url + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(user) });
  const identity = await login.json(), owner = identity.user?.id ?? identity.user?._id;
  if (!/^[a-f0-9]{24}$/.test(owner ?? '')) throw Error('Synthetic identity missing');
  config.services.broker = { image, user: '1000:1000', command: ['node', '--import', '/smoke/test/mock-model.mjs', '/smoke/broker.mjs'], ports: ['127.0.0.1:18889:8787'], read_only: true, tmpfs: ['/tmp'], volumes: [root + 'scripts/runtime-m1:/smoke:ro', dir + '/state:/state', dir + '/model.env:/secrets/model.env:ro'], environment: { BRIDGE_TOKEN: bridge, WORKER_TOKEN: worker, M1_OWNER: owner }, logging: { driver: 'none' } };
  config.services.runtime = { image, user: '1000:1000', command: ['node', '/smoke/worker.mjs'], read_only: true, tmpfs: ['/tmp'], volumes: [root + 'scripts/runtime-m1:/smoke:ro', dir + '/workspace:/workspace'], networks: ['execution'], environment: { WORKER_TOKEN: worker, BROKER_URL: 'http://broker:8787' }, logging: { driver: 'none' } };
  config.networks = { execution: { internal: true } }; config.services.broker.networks = ['default', 'execution'];
  save(); run(['compose', '-p', project, '-f', dir + '/compose.json', 'up', '-d', '--no-deps', '--pull', 'never', 'broker', 'runtime']);
  console.log(JSON.stringify({ url: meta.url, project, fixture: 'synthetic-only', registration: registration.status }));
} else throw Error('Use up or down');
