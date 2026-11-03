import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, statSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'personal-vm-prepare-'));
const script = fileURLToPath(new URL('./prepare.mjs', import.meta.url));
const source = join(dir, 'model-source.env'), out = join(dir, 'private');
const owner = '111111111111111111111111';
const fixture = 'MODEL_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1\nMODEL_API_KEY=synthetic-test-value\nMODEL_NAME=synthetic\n';
const run = id => spawnSync(process.execPath, [script, id, source, out], { encoding: 'utf8' });
try {
  writeFileSync(source, fixture, { mode: 0o600 });
  let result = run(owner);
  assert.equal(result.status, 0, 'initial prepare');
  assert.ok(!result.stdout.includes('synthetic-test-value'), 'secret omitted from output');
  const original = readFileSync(join(out, 'vm.env'), 'utf8');
  result = run(owner);
  assert.equal(result.status, 0, 'safe retry');
  assert.equal(readFileSync(join(out, 'vm.env'), 'utf8'), original, 'tokens stable on retry');
  assert.equal(run('222222222222222222222222').status, 1, 'owner change refused');
  assert.equal(readFileSync(join(out, 'vm.env'), 'utf8'), original, 'owner rejection preserves state');
  writeFileSync(source, fixture.replace('synthetic-test-value', 'changed-fixture'));
  assert.equal(run(owner).status, 1, 'implicit credential rotation refused');
  assert.equal(readFileSync(join(out, 'model.env'), 'utf8'), fixture);
  assert.equal(statSync(join(out, 'vm.env')).mode & 0o777, 0o600);
  assert.equal(statSync(join(out, 'model.env')).mode & 0o777, 0o400);
  console.log('PASS: synthetic prepare, stable retry, owner mismatch, rotation refusal and private file modes. No cloud access.');
} finally { rmSync(dir, { recursive: true, force: true }); }
