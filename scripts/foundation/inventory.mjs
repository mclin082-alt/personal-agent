import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../work/LibreChat/', import.meta.url));
const evidence = fileURLToPath(new URL('../../docs/delivery/evidence/d01/', import.meta.url));
mkdirSync(evidence, { recursive: true });
const packages = JSON.parse(readFileSync(`${root}package-lock.json`, 'utf8')).packages;
const counts = {};
const review = [];
for (const [path, pkg] of Object.entries(packages)) {
  if (!path.includes('node_modules/')) continue;
  const license = pkg.license || 'UNKNOWN';
  counts[license] = (counts[license] || 0) + 1;
  if (/LGPL|MPL|CC-BY|GPL|See LICENSE/.test(license)) {
    review.push({ path, version: pkg.version, license, dev: !!pkg.dev });
  }
}
const report = {
  tag: 'v0.8.8',
  commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  license: readFileSync(`${root}LICENSE`, 'utf8'),
  dependencyMetadataCounts: counts,
  dependenciesToReview: review,
  scope: 'Lockfile metadata inventory, including dev and optional platform packages; not complete legal clearance.',
};
writeFileSync(`${evidence}source-inventory.json`, JSON.stringify(report, null, 2));
console.log(`Inventory saved: ${Object.values(counts).reduce((a, b) => a + b, 0)} entries, ${counts.UNKNOWN} missing license metadata.`);
