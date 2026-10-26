import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { createInvite } from './ops.mjs';

const [mode, email] = process.argv.slice(2);
if (!['local', 'cloud'].includes(mode) || !email) {
  console.error('Usage: node app/chat/invite.mjs local|cloud <email>');
  process.exit(2);
}
try {
  const root = fileURLToPath(new URL('./', import.meta.url));
  const env = readFileSync(`${root}.env`, 'utf8');
  const base = env.match(/^DOMAIN_CLIENT=(.+)$/m)?.[1];
  if (!base) throw new Error('Origin not configured');
  const token = createInvite(mode, email);
  mkdirSync(`${root}private`, { recursive: true, mode: 0o700 });
  const file = `${root}private/invitation-${randomBytes(6).toString('hex')}.txt`;
  writeFileSync(file, `${base}/register?token=${token}\n`, { mode: 0o600, flag: 'wx' });
  console.log(`Invitation saved to ${file}; no email sent. Open privately; do not paste into chat.`);
} catch {
  console.error('Invitation preparation failed; no secret output.');
  process.exitCode = 1;
}
