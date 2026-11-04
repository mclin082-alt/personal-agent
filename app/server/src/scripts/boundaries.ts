import path from 'node:path';

/**
 * Module boundary rules (Stage 1 architecture §3, ADR 0012):
 * 1. Code outside a module may import only that module's index.ts, never its internal files.
 * 2. platform/ and db/ may not import any module.
 * 3. packages/domain does no IO: only relative imports and zod are allowed.
 * Paths are always posix-style and relative to the repository root.
 */

export interface SourceFile {
  readonly path: string;
  readonly content: string;
}

export interface Violation {
  readonly file: string;
  readonly specifier: string;
  readonly rule: 'module-internal' | 'platform-imports-module' | 'domain-io';
}

const SERVER_SRC = 'app/server/src';
const MODULES_DIR = `${SERVER_SRC}/modules`;
const DOMAIN_SRC = 'packages/domain/src';
const DOMAIN_ALLOWED_PACKAGES = new Set(['zod']);

const IMPORT_RE =
  /(?:^|[\s;])(?:import|export)\s+(?:type\s+)?(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;

export function importSpecifiers(content: string): string[] {
  const out: string[] = [];
  for (const m of content.matchAll(IMPORT_RE)) {
    const spec = m[1] ?? m[2];
    if (spec) out.push(spec);
  }
  return out;
}

function moduleOf(filePath: string): string | null {
  if (!filePath.startsWith(`${MODULES_DIR}/`)) return null;
  return filePath.slice(MODULES_DIR.length + 1).split('/')[0] ?? null;
}

function isModuleIndex(resolved: string, moduleName: string): boolean {
  const base = `${MODULES_DIR}/${moduleName}`;
  return [base, `${base}/index`, `${base}/index.ts`, `${base}/index.js`].includes(resolved);
}

export function findViolations(files: readonly SourceFile[]): Violation[] {
  const violations: Violation[] = [];
  for (const file of files) {
    const fromModule = moduleOf(file.path);
    const inPlatform =
      file.path.startsWith(`${SERVER_SRC}/platform/`) || file.path.startsWith(`${SERVER_SRC}/db/`);
    const inDomain = file.path.startsWith(`${DOMAIN_SRC}/`);

    for (const specifier of importSpecifiers(file.content)) {
      const relative = specifier.startsWith('.');

      if (inDomain) {
        if (!relative && !DOMAIN_ALLOWED_PACKAGES.has(specifier)) {
          violations.push({ file: file.path, specifier, rule: 'domain-io' });
        }
        continue;
      }
      if (!relative) continue;

      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file.path), specifier));
      const targetModule = moduleOf(resolved);
      if (!targetModule) continue;

      if (inPlatform) {
        violations.push({ file: file.path, specifier, rule: 'platform-imports-module' });
        continue;
      }
      if (targetModule !== fromModule && !isModuleIndex(resolved, targetModule)) {
        violations.push({ file: file.path, specifier, rule: 'module-internal' });
      }
    }
  }
  return violations;
}
