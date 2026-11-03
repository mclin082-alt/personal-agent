// Run only on the existing ChatUI server; creates separate files and leaves original config intact.
import { mkdirSync, readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root = fileURLToPath(new URL('../../', import.meta.url));
const dir = join(root, 'scripts/personal-vm/private');
mkdirSync(dir, { recursive: true, mode: 0o700 });
const vars = Object.fromEntries(readFileSync(join(dir, 'bridge.env'), 'utf8').trim().split('\n').map(line => line.split('=')));
if (!/^[a-f0-9]{64}$/.test(vars.BRIDGE_TOKEN ?? '')) throw Error('Independent VM bridge token required');
if (!existsSync(join(dir, 'server.crt'))) throw Error('Pinned VM certificate required');
const base = readFileSync(join(root, 'scripts/runtime-m1/private/librechat.yaml'), 'utf8');
if (!base.includes('name: M1Runtime') || base.includes('name: VM01Runtime')) throw Error('Unexpected source config');
const config = base + `\n    - name: VM01Runtime\n      apiKey: '\${VM01_BRIDGE_TOKEN}'\n      baseURL: https://172.18.188.161:18443/v1\n      headers:\n        X-M1-User: '{{LIBRECHAT_USER_ID}}'\n        Idempotency-Key: '{{LIBRECHAT_BODY_MESSAGEID}}'\n      models: { default: [vm01-agent], fetch: false }\n      titleConvo: false\n      modelDisplayLabel: Personal VM 01\n      dropParams: [stream_options]\n`;
writeFileSync(join(dir, 'librechat.yaml'), config, { mode: 0o644 });
writeFileSync(join(dir, 'chat.env'), `VM01_BRIDGE_TOKEN=${vars.BRIDGE_TOKEN}\nVM01_CONFIG_DIR=${dir}\n`, { mode: 0o600 });
chmodSync(join(dir, 'chat.env'), 0o600);
console.log('VM01 ChatUI configuration prepared separately; original config preserved. No credentials printed.');
