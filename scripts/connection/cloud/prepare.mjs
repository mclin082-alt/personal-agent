import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { mkdir, writeFile, chown } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';

// Store the invitation in a private file. Never print a credential or put it in
// shell arguments. Operator hands it to the experimenter outside model context.
const directory = resolve(process.argv[2] ?? 'work/connection-cloud/private');
await mkdir(directory, { recursive: true, mode: 0o700 });
const password = randomBytes(24).toString('base64url'), salt = randomBytes(16).toString('hex');
await writeFile(`${directory}/access.json`, JSON.stringify({ username: 'founder', salt, hash: scryptSync(password, salt, 32).toString('hex'), owner: randomUUID() }), { mode: 0o600, flag: 'wx' });
await writeFile(`${directory}/invitation.txt`, `用户名：founder\n密码：${password}\n仅用于短时 R01 实验，不是瑞幸凭证。请勿贴到聊天。\n`, { mode: 0o600, flag: 'wx' });
const evidence = resolve(dirname(directory), 'evidence');
await mkdir(evidence, { recursive: true, mode: 0o700 });
if (process.getuid?.() === 0) {
  await chown(`${directory}/access.json`, 1000, 1000);
  await chown(evidence, 1000, 1000);
}
console.log('Private invitation and access hash created; no credential printed.');
