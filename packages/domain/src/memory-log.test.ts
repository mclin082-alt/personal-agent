import { describe, expect, it } from 'vitest';
import { memoryLogBody, shanghaiDayRange, upkeepChanges, upkeepReplySchema } from './memory-log.ts';

describe('the memory trail (ADR 0046)', () => {
  it('renders a day oldest first, with where each change came from', () => {
    const body = memoryLogBody({
      day: '2026-12-04',
      entries: [
        {
          at: '2026-12-04T06:20:00Z',
          file: 'memory',
          kind: 'removed',
          line: null,
          old: '这周感冒了',
          source: 'upkeep',
          note: '感冒已经好了',
        },
        {
          at: '2026-12-04T06:05:00Z',
          file: 'memory',
          kind: 'added',
          line: '这周感冒了',
          old: null,
          source: 'chat',
          note: '这周感冒了在家',
        },
        {
          at: '2026-12-04T07:00:00Z',
          file: 'soul',
          kind: 'edited',
          line: null,
          old: null,
          source: 'you',
          note: null,
        },
        {
          at: '2026-12-04T07:30:00Z',
          file: 'memory',
          kind: 'upkeep',
          line: null,
          old: null,
          source: 'upkeep',
          note: null,
        },
      ],
    });
    expect(body).toBe(
      [
        '# 12月4日',
        '',
        '- 14:05 记下了（MEMORY.md）：这周感冒了 ← 你说：「这周感冒了在家」',
        '- 14:20 整理时划掉了（MEMORY.md）：这周感冒了 ← 整理：感冒已经好了',
        '- 15:00 你改了 SOUL.md',
        '- 15:30 整理了一次：没有要改的',
      ].join('\n'),
    );
  });

  it('a Shanghai day starts at 16:00 UTC the day before', () => {
    expect(shanghaiDayRange('2026-12-04').from.toISOString()).toBe('2026-12-03T16:00:00.000Z');
  });

  it('keeps the usable upkeep changes, at most five, and never for IDENTITY or SOUL; a page needs its name', () => {
    const reply = upkeepReplySchema.parse({
      changes: [
        { add: '下周去成都出差', section: '近况', replace: null, why: '对话里说了，没记' },
        { file: 'identity', add: '名字：坏', section: null, replace: '名字：' },
        { add: null, replace: null },
        { file: 'person', add: '室友', section: '关系', replace: null },
        ...Array.from({ length: 6 }, (_, i) => ({
          file: 'agents',
          add: `规矩${i}`,
          section: '教训',
          replace: null,
        })),
      ],
    });
    const c = upkeepChanges(reply);
    expect(c).toHaveLength(5);
    expect(c[0]).toEqual({
      file: 'memory',
      name: null,
      add: '下周去成都出差',
      section: '近况',
      replace: null,
      why: '对话里说了，没记',
      scope: null,
      until: null,
      claim: null,
    });
    expect(c.map((x) => x.file as string)).not.toContain('identity');
    expect(upkeepChanges(upkeepReplySchema.parse({ note: '没什么' }))).toEqual([]);
    // ADR 0051: a [Ln] mark copied from the numbered file is dropped; memory_changes is read too.
    expect(
      upkeepChanges(
        upkeepReplySchema.parse({
          memory_changes: [{ add: '[L3] - 早上回短一点', replace: '[L3] 早上', section: '偏好', claim: 0 }],
        }),
      )[0],
    ).toMatchObject({ add: '- 早上回短一点', replace: '早上', claim: 0 });
    const page = upkeepChanges(
      upkeepReplySchema.parse({
        changes: [{ file: 'person', name: '小王', add: '室友', section: '关系', replace: null }],
      }),
    );
    expect(page[0]?.name).toBe('小王');
    // Muse 1.2: a scoped rule keeps its range and last day.
    const scoped = upkeepChanges(
      upkeepReplySchema.parse({
        changes: [
          { add: '晚上别提醒喝水', section: '偏好', replace: null, scope: '这周内', until: '2026-12-13' },
        ],
      }),
    );
    expect(scoped[0]).toMatchObject({ scope: '这周内', until: '2026-12-13' });
  });
});
