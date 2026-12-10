import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createOpenAiCompatibleClient } from '../src/platform/llm.ts';
import { CASES } from './chat-regression/cases.ts';
import { playCase } from './chat-regression/run.ts';
import { openTestDatabases, resetUserData, type TestDatabases } from './db.ts';

/**
 * The chat regression set against the real model (chat round 2; owner rule 2026-11-14: every
 * new version is tested on it). Real server code and database, simulated clock, real model.
 * Skipped unless REPLAY_MODEL_API_KEY is set; run with `pnpm -F @pa/server replay:chat`. In the
 * agent's cloud environment the proxy adds the DeepSeek key: set the variable to `proxy-injected`
 * (the script makes Node use the proxy). It spends the owner's tokens: run it only after the
 * owner says so (owner rule 2026-12-10).
 * Optional: REPLAY_MODEL_BASE_URL, REPLAY_MODEL_NAME, REPLAY_MODEL_EXTRA_BODY (JSON);
 * REPLAY_ON_LIST=1 plays every case with the student on `PROACTIVE_USER_IDS` (`remember` and the
 * read path on), as for the owner.
 */
const key = process.env.REPLAY_MODEL_API_KEY;
const onList = process.env.REPLAY_ON_LIST === '1';

describe.skipIf(!key)('chat regression (real model)', () => {
  let dbs: TestDatabases;
  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  afterAll(async () => {
    await dbs.close();
  });
  const llm = createOpenAiCompatibleClient({
    // Defaults: the model the host uses (DeepSeek API, deepseek-flash, thinking off; ADR 0052).
    baseUrl: process.env.REPLAY_MODEL_BASE_URL ?? 'https://api.deepseek.com',
    apiKey: key ?? '',
    model: process.env.REPLAY_MODEL_NAME ?? 'deepseek-flash',
    timeoutMs: 60_000,
    ...(process.env.REPLAY_MODEL_EXTRA_BODY
      ? { extraBody: JSON.parse(process.env.REPLAY_MODEL_EXTRA_BODY) }
      : {}),
  });

  for (const c of CASES) {
    // A case with `repeat` is played that many times; every play must pass (Muse P3).
    const plays = c.repeat ?? 1;
    it(
      c.name,
      async () => {
        const problems: string[] = [];
        for (let n = 1; n <= plays; n++) {
          await resetUserData(dbs.owner);
          if (plays > 1) console.log(`--- play ${n} of ${plays}`);
          const results = await playCase(
            dbs,
            c,
            llm,
            (t) => {
              // The transcript is the evidence for the delivery record.
              console.log(
                `学生：${t.say}\n${t.replies.map((r) => `  助手：${r}`).join('\n')}${t.problems.length ? `\n  ✗ ${t.problems.join('; ')}` : ''}`,
              );
            },
            onList,
          );
          problems.push(...results.flatMap((r) => r.problems.map((p) => `play ${n}「${r.say}」: ${p}`)));
        }
        expect(problems).toEqual([]);
      },
      180_000 * plays,
    );
  }
});
