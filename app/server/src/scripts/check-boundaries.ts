import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findViolations, type SourceFile } from './boundaries.ts';

const repoRoot = path.resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const roots = ['app/server/src', 'packages/domain/src'];

async function collect(dir: string): Promise<SourceFile[]> {
  const out: SourceFile[] = [];
  for (const entry of await readdir(path.join(repoRoot, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...(await collect(rel)));
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      out.push({ path: rel, content: await readFile(path.join(repoRoot, rel), 'utf8') });
    }
  }
  return out;
}

const files = (await Promise.all(roots.map(collect))).flat();
const violations = findViolations(files);
if (violations.length > 0) {
  for (const v of violations) console.error(`${v.rule}: ${v.file} imports '${v.specifier}'`);
  process.exit(1);
}
console.log(`module boundaries ok (${files.length} files)`);
