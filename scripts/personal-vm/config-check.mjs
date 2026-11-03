// Static verification with synthetic values only; never loads operator credentials.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const result = spawnSync('docker', ['compose', '--project-name', 'personal-vm',
  '--env-file', '/dev/null', '-f', 'scripts/personal-vm/compose.yaml', 'config', '--format', 'json'], {
  cwd: root, encoding: 'utf8', timeout: 30000,
  env: { PATH: process.env.PATH, HOME: process.env.HOME,
    BRIDGE_TOKEN: 'synthetic-bridge', WORKER_TOKEN: 'synthetic-worker',
    M1_OWNER: '111111111111111111111111' },
});
if (result.status !== 0) throw Error('Compose validation failed; raw configuration withheld');
const config = JSON.parse(result.stdout);
const { runtime, broker } = config.services;
assert.deepEqual(Object.keys(runtime.networks), ['execution']);
assert.equal(config.networks.execution.internal, true);
assert.ok(broker.volumes.some(v => v.target === '/experiment/task-store.mjs'));
assert.ok(runtime.volumes.some(v => v.target === '/experiment/worker-contract.mjs'));
assert.equal(runtime.environment.MODEL_API_KEY, undefined);
assert.equal(runtime.environment.BRIDGE_TOKEN, undefined);
assert.equal(runtime.environment.BROKER_URL, 'http://broker:8787');
assert.ok(!runtime.volumes.some(v => v.target === '/secrets/model.env'));
assert.equal((runtime.ports ?? []).length, 0);
assert.equal(broker.ports.length, 1);
assert.equal(broker.ports[0].host_ip, '127.0.0.1');
for (const service of [runtime, broker]) {
  assert.equal(service.user, '1000:1000');
  assert.equal(service.read_only, true);
  assert.ok(service.cap_drop.includes('ALL'));
  assert.ok(service.security_opt.includes('no-new-privileges:true'));
  assert.ok(!service.privileged);
  assert.ok(!service.volumes.some(v => /docker\.sock/.test(v.source)));
}
console.log('PASS: synthetic Compose checks; internal execution network, secret separation, loopback broker and restricted containers. No containers started.');
const tlsResult = spawnSync('docker', ['compose', '--project-name', 'personal-vm', '--env-file', '/dev/null',
  '-f', 'scripts/personal-vm/compose.yaml', '-f', 'scripts/personal-vm/compose.tls.yaml', 'config', '--format', 'json'], {
  cwd: root, encoding: 'utf8', timeout: 30000,
  env: { PATH: process.env.PATH, HOME: process.env.HOME,
    BRIDGE_TOKEN: 'synthetic-bridge', WORKER_TOKEN: 'synthetic-worker',
    M1_OWNER: '111111111111111111111111', VM_PRIVATE_IP: '172.18.188.161', TRUSTED_PLATFORM_IP: '172.17.74.70' },
});
assert.equal(tlsResult.status, 0, 'TLS compose merge');
const tlsConfig = JSON.parse(tlsResult.stdout);
assert.deepEqual(Object.keys(tlsConfig.services.runtime.networks), ['execution']);
assert.equal(tlsConfig.networks.control.internal, true);
assert.deepEqual(Object.keys(tlsConfig.services.ingress.networks).sort(), ['control', 'egress']);
assert.equal(tlsConfig.services.ingress.ports[0].host_ip, '172.18.188.161');
assert.equal(tlsConfig.services.ingress.environment.MODEL_API_KEY, undefined);
assert.ok(!tlsConfig.services.runtime.volumes.some(v => v.target === '/tls'));
console.log('PASS: private TLS ingress binds only VM private IP; execution container has no TLS key or control network.');
