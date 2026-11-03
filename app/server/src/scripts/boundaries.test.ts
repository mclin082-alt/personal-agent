import { describe, expect, it } from 'vitest';
import { findViolations, importSpecifiers } from './boundaries.ts';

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
});
