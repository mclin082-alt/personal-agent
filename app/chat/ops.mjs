import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./', import.meta.url));
export function compose(mode, args, input) {
  const result = spawnSync('bash', ['run.sh', mode, ...args], {
    cwd: root, input, encoding: 'utf8', timeout: 180000, maxBuffer: 2 * 1024 * 1024,
  });
  if (result.status !== 0) throw new Error(`Compose operation failed (status ${result.status ?? 'timeout'}); raw output withheld.`);
  return result.stdout;
}

// The stock invite CLI requires email delivery. Reuse its server-side invite
// implementation directly, without sending mail or logging the resulting token.
export function createInvite(mode, email) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Invalid email');
  const script = `
    let raw = '';
    process.stdin.on('data', d => raw += d);
    process.stdin.on('end', async () => {
      try {
        const mongoose = require('mongoose');
        require('@librechat/data-schemas').createModels(mongoose);
        const connect = require('./config/connect');
        await connect();
        const { createInvite } = require('@librechat/api');
        const { createToken, findToken } = require('./api/models');
        const token = await createInvite(JSON.parse(raw).email, { createToken, findToken });
        if (typeof token !== 'string') process.exit(2);
        process.stdout.write('C01_INVITE=' + token + '\\n');
        process.exit(0);
      } catch { process.exit(2); }
    });`;
  const output = compose(mode, ['exec', '-T', 'api', 'node', '-e', script], JSON.stringify({ email: email.trim().toLowerCase() }));
  const token = output.split('\n').find(line => line.startsWith('C01_INVITE='))?.slice(11);
  if (!token) throw new Error('Invite creation returned no token');
  return token;
}
