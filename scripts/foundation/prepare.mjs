import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../work/LibreChat/', import.meta.url));
const path = `${root}.env`;
if (existsSync(path)) {
  let env = readFileSync(path, 'utf8');
  for (const key of ['UID', 'GID']) {
    if (!new RegExp(`^${key}=`, 'm').test(env)) env += `\n${key}=1000\n`;
  }
  writeFileSync(path, env, { mode: 0o600 });
  console.log('Existing local .env preserved.');
} else {
  let env = readFileSync(`${root}.env.example`, 'utf8');
  const values = {
    CREDS_KEY: randomBytes(32).toString('hex'),
    CREDS_IV: randomBytes(16).toString('hex'),
    JWT_SECRET: randomBytes(32).toString('hex'),
    JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
    MEILI_MASTER_KEY: randomBytes(32).toString('hex'),
    DEBUG_LOGGING: 'false',
    DEBUG_CONSOLE: 'false',
    UID: '1000',
    GID: '1000',
  };
  for (const [key, value] of Object.entries(values)) {
    const pattern = new RegExp(`^${key}=.*$`, 'm');
    env = pattern.test(env) ? env.replace(pattern, `${key}=${value}`) : `${env}\n${key}=${value}\n`;
  }
  env += '\nENDPOINTS=custom\nTRUST_PROXY=0\n';
  writeFileSync(path, env, { mode: 0o600, flag: 'wx' });
  chmodSync(path, 0o600);
  console.log('Generated local .env with random secrets; values are not printed.');
}
