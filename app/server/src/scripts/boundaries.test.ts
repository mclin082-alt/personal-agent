import { describe, expect, it } from 'vitest';
import { findViolations, importSpecifiers, SYSTEM_DB_ALLOWLIST } from './boundaries.ts';

describe('importSpecifiers', () => {
  it('finds static, type, re-export, side-effect and dynamic imports', () => {
    const src = `
import a from './a.ts';
import type { B } from "../b.ts";
export { c } from './c.ts';
import './side.ts';
const d = await import('./d.ts');
`;
    expect(importSpecifiers(src)).toEqual(['./a.ts', '../b.ts', './c.ts', './side.ts', './d.ts']);
  });
});

describe('findViolations', () => {
  it('allows importing another module through its index', () => {
    const v = findViolations([
      { path: 'app/server/src/modules/tasks/service.ts', content: `import { x } from '../inbox/index.ts';` },
      { path: 'app/server/src/app.ts', content: `import { y } from './modules/system/index.ts';` },
    ]);
    expect(v).toEqual([]);
  });

  it('allows imports inside the same module', () => {
    const v = findViolations([
      { path: 'app/server/src/modules/tasks/index.ts', content: `export * from './repo.ts';` },
    ]);
    expect(v).toEqual([]);
  });

  it('rejects importing another module internals', () => {
    const v = findViolations([
      { path: 'app/server/src/modules/tasks/service.ts', content: `import { r } from '../inbox/repo.ts';` },
      { path: 'app/server/src/app.ts', content: `import { r } from './modules/system/routes.ts';` },
    ]);
    expect(v.map((x) => x.rule)).toEqual(['module-internal', 'module-internal']);
  });

  it('rejects platform importing a module', () => {
    const v = findViolations([
      { path: 'app/server/src/platform/db.ts', content: `import { x } from '../modules/system/index.ts';` },
    ]);
    expect(v).toEqual([
      {
        file: 'app/server/src/platform/db.ts',
        specifier: '../modules/system/index.ts',
        rule: 'platform-imports-module',
      },
    ]);
  });

  it('rejects IO and other packages in domain', () => {
    const v = findViolations([
      {
        path: 'packages/domain/src/x.ts',
        content: `import { z } from 'zod';\nimport fs from 'node:fs';\nimport pg from 'pg';\nimport { y } from './y.ts';`,
      },
    ]);
    expect(v.map((x) => x.specifier)).toEqual(['node:fs', 'pg']);
  });

  it('rejects importing the pa_system handle outside the allowlist', () => {
    const v = findViolations([
      {
        path: 'app/server/src/modules/tasks/repo.ts',
        content: `import type { SystemDb } from '../../platform/db-system.ts';`,
      },
      {
        path: 'app/server/src/modules/identity/repo.ts',
        content: `import { x } from '../../platform/db-system';`,
      },
      {
        path: 'app/server/src/main-cli.ts',
        content: `import { createSystemDatabase } from './platform/db-system.ts';`,
      },
    ]);
    expect(v.map((x) => [x.file, x.rule])).toEqual([
      ['app/server/src/modules/tasks/repo.ts', 'system-db'],
      ['app/server/src/modules/identity/repo.ts', 'system-db'],
      ['app/server/src/main-cli.ts', 'system-db'],
    ]);
  });

  it('allows the pa_system handle in allowlisted files, each with a reason', () => {
    const files = Object.keys(SYSTEM_DB_ALLOWLIST);
    expect(files.length).toBeGreaterThan(0);
    for (const reason of Object.values(SYSTEM_DB_ALLOWLIST)) expect(reason.length).toBeGreaterThan(10);
    const v = findViolations([
      {
        path: 'app/server/src/modules/identity/system-repo.ts',
        content: `import type { SystemDb } from '../../platform/db-system.ts';`,
      },
      {
        path: 'app/server/src/services.ts',
        content: `import type { SystemDb } from './platform/db-system.ts';`,
      },
    ]);
    expect(v).toEqual([]);
  });
});
