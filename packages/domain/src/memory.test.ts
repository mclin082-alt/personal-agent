import { describe, expect, it } from 'vitest';
import {
  addCoffeeOrder,
  applyDaily,
  applyRemember,
  assistantName,
  coffeeMemoryBody,
  MEMORY_DEFAULTS,
  MEMORY_DOC_MAX_CHARS,
  memorySection,
  rememberArgsSchema,
  rememberReply,
  usualCoffee,
} from './memory.ts';
import { changesPath, dailyPath, parseLayerPath } from './memory-pages.ts';

const drink = (skuCode: string, name = '标准美式') => ({
  deptId: 2,
  storeName: '校园店',
  productId: 2500,
  skuCode,
  name,
  options: '大杯/冰',
});

describe('coffee memory', () => {
  it('counts repeat orders; the usual is the most ordered, then the most recent', () => {
    let m = addCoffeeOrder(null, drink('A'), new Date('2026-11-01T02:00:00Z'));
    m = addCoffeeOrder(m, drink('B', '生椰拿铁'), new Date('2026-11-02T02:00:00Z'));
    expect(usualCoffee(m)?.skuCode).toBe('B');
    m = addCoffeeOrder(m, drink('A'), new Date('2026-11-03T02:00:00Z'));
    expect(usualCoffee(m)).toMatchObject({ skuCode: 'A', count: 2 });
    expect(m.drinks).toHaveLength(2);
  });

  it('keeps at most five drinks', () => {
    let m = null;
    for (let i = 0; i < 7; i++) m = addCoffeeOrder(m, drink(`S${i}`), new Date(Date.UTC(2026, 10, 1 + i)));
    expect(m?.drinks).toHaveLength(5);
  });

  it('the text is generated from the data', () => {
    const m = addCoffeeOrder(null, drink('A'), new Date('2026-11-09T02:00:00Z'));
    expect(coffeeMemoryBody(m)).toBe(
      '来自你在这里付过款的瑞幸订单。\n- 常点：标准美式（大杯/冰），瑞幸校园店，1 次，最近 11月9日',
    );
    expect(usualCoffee(null)).toBeNull();
  });
});

describe('the memory document (ADR 0043)', () => {
  const d1 = new Date('2026-12-01T02:00:00Z');
  const d2 = new Date('2026-12-02T02:00:00Z');
  const add = (text: string, section: string | null = null) => ({ add: text, section, replace: null });

  it('files a dated line under its section, making the section when it is missing', () => {
    let r = applyRemember('', add('在等导员回奖学金材料', '没办完的事'), d1);
    expect(r.body).toBe('## 没办完的事\n- 在等导员回奖学金材料（12月1日）');
    r = applyRemember(r.body, add('这周感冒了', '近况'), d2);
    r = applyRemember(r.body, add('想买去成都的票', '没办完的事'), d2);
    expect(r.body).toBe(
      '## 没办完的事\n- 在等导员回奖学金材料（12月1日）\n- 想买去成都的票（12月2日）\n\n## 近况\n- 这周感冒了（12月2日）',
    );
    expect(rememberReply(r.outcome)).toBe('记下了：想买去成都的票');
  });

  it('keeps what the student typed, headings or not', () => {
    const typed = '大三，计算机专业\n周一到周五上午有课';
    const r = applyRemember(typed, add('早上别发长消息', '偏好'), d1);
    expect(r.body).toBe(`${typed}\n\n## 偏好\n- 早上别发长消息（12月1日）`);
  });

  it('replaces the one line named by part of its text, in place', () => {
    const doc = '## 近况\n- 这周感冒，在宿舍休息（12月1日）\n- 期末周（12月1日）';
    const r = applyRemember(doc, { add: '感冒好了', section: null, replace: '感冒，在宿舍' }, d2);
    expect(r.body).toBe('## 近况\n- 感冒好了（12月2日）\n- 期末周（12月1日）');
    expect(rememberReply(r.outcome)).toBe('已更新：感冒好了（替换了：这周感冒，在宿舍休息）');
  });

  it('removes a line, including one the student typed without a date', () => {
    const r = applyRemember(
      '大三\n还没买去成都的票',
      { add: null, section: null, replace: '还没买去成都的票' },
      d2,
    );
    expect(r.body).toBe('大三');
    expect(rememberReply(r.outcome)).toBe('划掉了：还没买去成都的票');
  });

  it('changes nothing when the line is not there or more than one line fits', () => {
    const doc = '- 高铁票没订（12月1日）\n- 门票没订（12月1日）';
    const missing = applyRemember(doc, { add: '订好了', section: null, replace: '午饭' }, d2);
    expect(missing).toEqual({ body: doc, outcome: { kind: 'not_found', target: '午饭' } });
    expect(rememberReply(missing.outcome)).toBe('记忆里没找到「午饭」，没有改动。');
    const two = applyRemember(doc, { add: null, section: null, replace: '没订' }, d2);
    expect(two.body).toBe(doc);
    expect(two.outcome.kind).toBe('ambiguous');
  });

  it('the same fact again only gets the new day', () => {
    const r = applyRemember('## 偏好\n- 高铁要靠窗（12月1日）', add('高铁要靠窗', '偏好'), d2);
    expect(r.body).toBe('## 偏好\n- 高铁要靠窗（12月2日）');
  });

  it('refuses to grow past the cap, but may still remove', () => {
    const big = `- ${'很长'.repeat(MEMORY_DOC_MAX_CHARS / 2 - 2)}`;
    const r = applyRemember(big, add('再加一条', '近况'), d1);
    expect(r).toEqual({ body: big, outcome: { kind: 'full' } });
    expect(rememberReply(r.outcome)).toContain('记忆满了');
  });

  it('validates the arguments: something to add or to replace', () => {
    expect(rememberArgsSchema.safeParse({ add: null, section: '近况', replace: null }).success).toBe(false);
    const p = rememberArgsSchema.parse({ add: '  这周  感冒 ', section: '## 近况', replace: '' });
    expect(p).toEqual({
      file: 'memory',
      name: null,
      inferred: false,
      add: '这周 感冒',
      section: '近况',
      replace: null,
      scope: null,
      until: null,
    });
    expect(
      rememberArgsSchema.parse({
        add: 'x',
        section: null,
        replace: null,
        scope: ' 这周内 ',
        until: '2026-12-13',
      }),
    ).toMatchObject({ scope: '这周内', until: '2026-12-13' });
    expect(
      rememberArgsSchema.parse({ add: 'x', section: null, replace: null, until: '下周' }).until,
    ).toBeNull();
    expect(rememberArgsSchema.parse({ file: 'agents', add: 'x', section: null, replace: null }).file).toBe(
      'agents',
    );
    expect(
      rememberArgsSchema.safeParse({ file: 'coffee', add: 'x', section: null, replace: null }).success,
    ).toBe(false);
    // ADR 0048: a page needs its name; the name is cleaned of path characters.
    expect(
      rememberArgsSchema.safeParse({ file: 'person', add: 'x', section: '关系', replace: null }).success,
    ).toBe(false);
    const page = rememberArgsSchema.parse({
      file: 'person',
      name: ' 小/王 ',
      add: '室友',
      section: '关系',
      replace: null,
      inferred: true,
    });
    expect([page.file, page.name, page.inferred]).toEqual(['person', '小王', true]);
  });
});

describe("the assistant's own files (ADR 0045)", () => {
  const d1 = new Date('2026-12-03T04:00:00Z');

  it('reads its name from IDENTITY.md, with the default when there is none', () => {
    expect(assistantName(null)).toBe('助理');
    expect(assistantName(MEMORY_DEFAULTS.identity)).toBe('助理');
    expect(assistantName('## 名字\n- 名字：小林')).toBe('小林');
    expect(assistantName('- 名字: **阿福**（12月3日）')).toBe('阿福');
    expect(assistantName('- 名字：')).toBe('助理');
  });

  it('renames: the 名字 line is replaced, without a date, and the reply says the new name', () => {
    const r = applyRemember(
      MEMORY_DEFAULTS.identity ?? '',
      { add: '名字：小林', section: null, replace: '名字：助理' },
      d1,
      { dated: false, max: 300 },
    );
    expect(r.body).toBe('## 名字\n- 名字：小林');
    expect(assistantName(r.body)).toBe('小林');
    expect(rememberReply(r.outcome, 'identity')).toBe('以后我叫小林。');
  });

  it('a lesson goes into AGENTS.md with its day, and the reply names the file', () => {
    const r = applyRemember('', { add: '别每次都问要不要提醒', section: '教训', replace: null }, d1);
    expect(r.body).toBe('## 教训\n- 别每次都问要不要提醒（12月3日）');
    expect(rememberReply(r.outcome, 'agents')).toBe('记下了（AGENTS.md）：别每次都问要不要提醒');
    expect(rememberReply({ kind: 'not_found', target: '感叹号' }, 'soul')).toBe(
      'SOUL.md 里没找到「感叹号」，没有改动。',
    );
  });

  it('each file has its own cap', () => {
    const r = applyRemember('', { add: 'x'.repeat(100), section: null, replace: null }, d1, { max: 50 });
    expect(r.outcome).toEqual({ kind: 'full' });
  });
});

describe('three sections and the daily note (ADR 0049, ADR 0050)', () => {
  const at = new Date('2026-12-08T06:30:00Z'); // 14:30 Shanghai

  it('files a line under 事实 when no section or an old one is given', () => {
    expect(memorySection(null)).toBe('事实');
    for (const old of ['近况', '没办完的事', '决定', '其他']) expect(memorySection(old)).toBe('事实');
    expect(memorySection('偏好')).toBe('偏好');
    expect(memorySection('承诺')).toBe('承诺');
    expect(memorySection('我的口头禅')).toBe('我的口头禅');
  });

  it('a note line carries its time; the same line twice is kept once; replace and remove work by text', () => {
    const one = applyDaily('', { add: '交了实验报告', replace: null }, at);
    expect(one).toEqual({ body: '- 14:30 交了实验报告', outcome: { kind: 'added', line: '交了实验报告' } });
    expect(applyDaily(one.body, { add: '交了实验报告', replace: null }, at).body).toBe(one.body);
    const two = applyDaily(one.body, { add: '下午头疼', replace: null }, new Date('2026-12-08T08:05:00Z'));
    expect(two.body).toBe('- 14:30 交了实验报告\n- 16:05 下午头疼');
    const fixed = applyDaily(two.body, { add: '下午头疼，吃了药好了', replace: '下午头疼' }, at);
    expect(fixed.outcome).toEqual({ kind: 'replaced', line: '下午头疼，吃了药好了', old: '下午头疼' });
    expect(applyDaily(fixed.body, { add: null, replace: '实验报告' }, at)).toEqual({
      body: '- 14:30 下午头疼，吃了药好了',
      outcome: { kind: 'removed', old: '交了实验报告' },
    });
    expect(applyDaily('', { add: 'x'.repeat(10), replace: null }, at, 5).outcome).toEqual({ kind: 'full' });
  });

  it('the reply names the note, not memory', () => {
    expect(rememberReply({ kind: 'added', line: '交了实验报告' }, 'daily:2026-12-08')).toBe(
      '记在今天的笔记：交了实验报告',
    );
    expect(rememberReply({ kind: 'not_found', target: '头疼' }, 'daily:2026-12-08')).toBe(
      '今天的笔记里没找到「头疼」，没有改动。',
    );
  });

  it('notes are at memory/YYYY-MM-DD.md; the trail moved to memory/changes/', () => {
    expect(dailyPath('2026-12-08')).toBe('memory/2026-12-08.md');
    expect(changesPath('2026-12-08')).toBe('memory/changes/2026-12-08.md');
    expect(parseLayerPath('memory/2026-12-08.md')).toEqual({ kind: 'daily', name: '2026-12-08' });
    expect(parseLayerPath('memory/changes/2026-12-08.md')).toBeNull();
  });

  it('a topic line can be long; daily is a file remember takes', () => {
    const long = `考研复试：${'细节'.repeat(150)}`;
    expect(rememberArgsSchema.parse({ add: long, section: null, replace: null }).add).toBe(long);
    expect(rememberArgsSchema.parse({ file: 'daily', add: '头疼', section: null, replace: null }).file).toBe(
      'daily',
    );
  });
});
