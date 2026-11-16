import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CASES } from './chat-regression/cases.ts';
import { playCase } from './chat-regression/run.ts';
import { openTestDatabases, resetUserData, type TestDatabases } from './db.ts';
import { fakeLlm } from './fake-llm.ts';

/**
 * The chat regression set with a scripted model (chat round 2): the server's part. The same
 * cases run against the real model with `pnpm -F @pa/server replay:chat`.
 */
describe('chat regression (scripted model)', () => {
  let dbs: TestDatabases;
  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
  });
  afterAll(async () => {
    await dbs.close();
  });

  for (const c of CASES) {
    it(c.name, async () => {
      const said = c.turns.filter((t) => !t.tap);
      const llm = fakeLlm(said.map((t) => t.scripted ?? ''));
      const results = await playCase(dbs, c, llm.client);
      expect(results.flatMap((r) => r.problems.map((p) => `「${r.say}」: ${p}`))).toEqual([]);
      // Every model call saw the student's own words.
      for (const [i, call] of llm.calls.entries()) expect(call.user).toContain(said[i]?.say);
    });
  }
});
