// Run on the operator's VM with an existing authorized model file. Never prints secrets.
import { mkdirSync, readFileSync, writeFileSync, existsSync, chmodSync, chownSync, lstatSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';

const [owner, modelSource, outputDir] = process.argv.slice(2);
if (!/^[a-f0-9]{24}$/.test(owner ?? '') || !modelSource) {
  throw Error('Usage: node prepare.mjs <trusted-owner-id> <authorized-model-file> [private-directory]');
}
const privateDir = resolve(outputDir ?? fileURLToPath(new URL('./private', import.meta.url)));
const ensureRegular = path => {
  if (!lstatSync(path).isFile() || lstatSync(path).isSymbolicLink()) throw Error('Regular files required');
};
ensureRegular(modelSource);
const lines = readFileSync(modelSource, 'utf8').split('\n');
const values = Object.fromEntries(['MODEL_BASE_URL', 'MODEL_API_KEY', 'MODEL_NAME'].map(key => {
  const matches = lines.filter(line => line.startsWith(key + '='));
  if (matches.length !== 1 || !matches[0].slice(key.length + 1).trim()) throw Error('Model configuration missing or ambiguous');
  return [key, matches[0].slice(key.length + 1)];
}));
const endpoint = new URL(values.MODEL_BASE_URL);
if (endpoint.protocol !== 'https:' || !endpoint.hostname.endsWith('.aliyuncs.com') || endpoint.username || endpoint.password) {
  throw Error('Official HTTPS model endpoint required');
}
mkdirSync(privateDir, { recursive: true, mode: 0o700 });
if (lstatSync(privateDir).isSymbolicLink()) throw Error('Private directory must not be a symlink');
chmodSync(privateDir, 0o700);
const envPath = join(privateDir, 'vm.env');
const expectedModel = Object.entries(values).map(([key, value]) => `${key}=${value}`).join('\n') + '\n';
const modelPath = join(privateDir, 'model.env');
// Validate existing state before making changes. Never rotate tokens during retry.
if (existsSync(envPath)) {
  ensureRegular(envPath);
  const env = Object.fromEntries(readFileSync(envPath, 'utf8').trim().split('\n').map(line => line.split('=')));
  if (env.M1_OWNER !== owner || !/^[a-f0-9]{64}$/.test(env.BRIDGE_TOKEN ?? '') || !/^[a-f0-9]{64}$/.test(env.WORKER_TOKEN ?? '')) {
    throw Error('Existing owner or token configuration differs; preserved unchanged');
  }
}
if (existsSync(modelPath)) {
  ensureRegular(modelPath);
  if (readFileSync(modelPath, 'utf8') !== expectedModel) throw Error('Existing model configuration differs; preserved unchanged');
}
if (!existsSync(envPath)) writeFileSync(envPath,
  `BRIDGE_TOKEN=${randomBytes(32).toString('hex')}\nWORKER_TOKEN=${randomBytes(32).toString('hex')}\nM1_OWNER=${owner}\n`,
  { mode: 0o600, flag: 'wx' });
chmodSync(envPath, 0o600);
if (!existsSync(modelPath)) writeFileSync(modelPath, expectedModel, { mode: 0o400, flag: 'wx' });
chmodSync(modelPath, 0o400);
for (const name of ['state', 'workspace']) {
  const path = join(privateDir, name);
  mkdirSync(path, { recursive: true, mode: 0o700 });
  if (lstatSync(path).isSymbolicLink()) throw Error('State directories must not be symlinks');
  chmodSync(path, 0o700);
  if (process.getuid() === 0) chownSync(path, 1000, 1000);
}
if (process.getuid() === 0) chownSync(modelPath, 1000, 1000);
console.log(JSON.stringify({ prepared: true, tokensPreservedOnRetry: true,
  containerOwnershipReady: process.getuid() === 0, credentialsPrinted: false }));
