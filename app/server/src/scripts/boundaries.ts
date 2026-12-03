import path from 'node:path';

/**
 * Module boundary rules (Stage 1 architecture §3, ADR 0012):
 * 1. Code outside a module may import only that module's index.ts, never its internal files.
 * 2. platform/ and db/ may not import any module.
 * 3. packages/domain does no IO: only relative imports and zod are allowed.
 * 4. Only files on SYSTEM_DB_ALLOWLIST may import platform/db-system (the pa_system handle,
 *    which bypasses RLS; ADR 0015). Adding a file needs a reason here and in code review.
 * Paths are always posix-style and relative to the repository root.
 */

export interface SourceFile {
  readonly path: string;
  readonly content: string;
}

export interface Violation {
  readonly file: string;
  readonly specifier: string;
  readonly rule: 'module-internal' | 'platform-imports-module' | 'domain-io' | 'system-db';
}

const SERVER_SRC = 'app/server/src';
const MODULES_DIR = `${SERVER_SRC}/modules`;
const DOMAIN_SRC = 'packages/domain/src';
const DOMAIN_ALLOWED_PACKAGES = new Set(['zod']);
const SYSTEM_DB_MODULE = `${SERVER_SRC}/platform/db-system`;

/** Files allowed to import the pa_system handle, each with its reason. */
export const SYSTEM_DB_ALLOWLIST: Readonly<Record<string, string>> = {
  [`${SERVER_SRC}/main-api.ts`]: 'wiring: creates the pa_system pool',
  [`${SERVER_SRC}/modules/identity/system-repo.ts`]:
    'pre-session paths: login lookup, invite registration, session lookup, password reset; admin CLI',
  [`${SERVER_SRC}/scripts/admin.ts`]: 'admin CLI: invite codes, reset links, usage report',
  [`${SERVER_SRC}/scripts/seed-demo.ts`]:
    'demo seed CLI: creates the Today demo account before a session can exist (ADR 0042)',
  [`${SERVER_SRC}/main-worker.ts`]: 'wiring: creates the pa_system pool for the budget breaker',
  [`${SERVER_SRC}/services.ts`]:
    'wiring: hands the handle to the identity repo, the budget breaker and the channels and reminders system repos only',
  [`${SERVER_SRC}/modules/channels/system-repo.ts`]:
    'worker receive loops: lists the ids of live WeChat connections across students (ADR 0031)',
  [`${SERVER_SRC}/modules/reminders/system-repo.ts`]:
    'reminder scan: which open tasks of which students may be due, ids and times only (ADR 0035)',
  [`${SERVER_SRC}/platform/owner-stats.ts`]:
    'admin stats: counts across students through id, status and time columns only (ADR 0033)',
  [`${SERVER_SRC}/platform/llm-budget.ts`]:
    'global monthly budget breaker: sums llm_usage across students (ADR 0014)',
};

function isSystemDb(resolved: string): boolean {
  return [SYSTEM_DB_MODULE, `${SYSTEM_DB_MODULE}.ts`, `${SYSTEM_DB_MODULE}.js`].includes(resolved);
}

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
      if (isSystemDb(resolved) && !(file.path in SYSTEM_DB_ALLOWLIST)) {
        violations.push({ file: file.path, specifier, rule: 'system-db' });
        continue;
      }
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
