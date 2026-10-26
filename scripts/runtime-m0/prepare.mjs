import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('./', import.meta.url));
mkdirSync(`${root}private`, { recursive: true, mode: 0o700 });
for (const name of ['state','workspace']) mkdirSync(`${root}private/${name}`, { recursive:true,mode:0o700 });
if (!existsSync(`${root}private/experiment.env`)) {
  const vars = {
    HOST_UID: String(process.getuid()), HOST_GID: String(process.getgid()),
    BRIDGE_TOKEN: randomBytes(32).toString('hex'), WORKER_TOKEN: randomBytes(32).toString('hex'),
    JWT_SECRET: randomBytes(32).toString('hex'), JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
    CREDS_KEY: randomBytes(32).toString('hex'), CREDS_IV: randomBytes(16).toString('hex'),
  };
  writeFileSync(`${root}private/experiment.env`, Object.entries(vars).map(([k,v])=>`${k}=${v}`).join('\n')+'\n', { mode: 0o600, flag:'wx' });
}
// The existing key file is mounted only into the trusted broker. Never copied or printed.
const env = readFileSync(`${root}../../app/chat/.env`, 'utf8');
if (!/^MODEL_API_KEY=.+$/m.test(env)) throw new Error('Existing model authorization missing');
console.log('M0 independent synthetic configuration ready; existing model file stays private.');
