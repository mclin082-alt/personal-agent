import { mkdirSync, existsSync, writeFileSync, chmodSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('./', import.meta.url));
const smoke = process.argv.includes('--smoke');
const target = `${dir}${smoke ? 'private/smoke.env' : '.env'}`;
mkdirSync(`${dir}private`, { recursive: true, mode: 0o700 });
if (existsSync(target)) {
  console.log('Existing configuration preserved.');
  process.exit(0);
}
const values = {
  DOMAIN_CLIENT: 'http://localhost:3081',
  DOMAIN_SERVER: 'http://localhost:3081',
  TRUST_PROXY: '0',
  SESSION_COOKIE_SECURE: 'false',
  CREDS_KEY: randomBytes(32).toString('hex'),
  CREDS_IV: randomBytes(16).toString('hex'),
  JWT_SECRET: randomBytes(32).toString('hex'),
  JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
  MODEL_BASE_URL: smoke ? 'http://mock:8080/v1' : '',
  MODEL_NAME: smoke ? 'foundation-smoke' : 'qwen-plus',
  MODEL_API_KEY: smoke ? 'synthetic-local-fixture' : '',
};
writeFileSync(target, Object.entries(values).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', { flag: 'wx', mode: 0o600 });
chmodSync(target, 0o600);
console.log(smoke ? 'Synthetic configuration prepared; no real inference.' : 'Configuration prepared; model authorization still required.');
