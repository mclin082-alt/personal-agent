import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const domain = process.argv[2];
if (!domain || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
  console.error('Usage: node app/chat/domain.mjs <public-hostname>');
  process.exit(2);
}
const path = fileURLToPath(new URL('./.env', import.meta.url));
const values = Object.fromEntries(readFileSync(path, 'utf8').trim().split('\n').map(line => line.split(/=(.*)/s).slice(0, 2)));
Object.assign(values, { CHAT_DOMAIN: domain, DOMAIN_CLIENT: `https://${domain}`, DOMAIN_SERVER: `https://${domain}`, TRUST_PROXY: '1', SESSION_COOKIE_SECURE: 'true' });
writeFileSync(`${path}.pending`, Object.entries(values).map(([key, value]) => `${key}=${value}`).join('\n') + '\n', { mode: 0o600, flag: 'wx' });
renameSync(`${path}.pending`, path);
console.log('HTTPS origin saved; no cloud resources changed.');
