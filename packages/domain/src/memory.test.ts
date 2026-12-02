import { describe, expect, it } from 'vitest';
import {
  addCoffeeOrder,
  applyRemember,
  coffeeMemoryBody,
  judgmentMemoryBody,
  rememberArgsSchema,
  rememberReply,
  usualCoffee,
} from './memory.ts';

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

describe('judgment memory (ADR 0041)', () => {
  const at = (iso: string) => new Date(iso);
  const add = (text: string) => ({ add: text, drop: null });

  it('adds newest first, numbers the lines and dates them', () => {
    let m = applyRemember(
      'open_loops',
      null,
      add('在等导员回奖学金材料'),
      at('2026-12-01T02:00:00Z'),
      'a',
    ).memory;
    m = applyRemember('open_loops', m, add('想买去成都的票'), at('2026-12-02T02:00:00Z'), 'b').memory;
    expect(judgmentMemoryBody('open_loops', m, at('2026-12-02T03:00:00Z'))).toBe(
      '1. 想买去成都的票（12月2日）\n2. 在等导员回奖学金材料（12月1日）',
    );
  });

  it('drops a line by its number, and can replace it in the same call', () => {
    let m = applyRemember('status', null, add('感冒了，在家休息'), at('2026-12-01T02:00:00Z'), 'a').memory;
    m = applyRemember('status', m, add('期末周'), at('2026-12-02T02:00:00Z'), 'b').memory;
    const r = applyRemember('status', m, { add: '感冒好了', drop: 2 }, at('2026-12-03T02:00:00Z'), 'c');
    expect(r.dropped?.text).toBe('感冒了，在家休息');
    expect(r.memory.lines.map((l) => l.text)).toEqual(['感冒好了', '期末周']);
    expect(rememberReply('status', r)).toBe('已更新（近况）：感冒好了（替换了：感冒了，在家休息）');
  });

  it('a number that is not in the file changes nothing', () => {
    const m = applyRemember('preferences', null, add('早上别发长消息'), at('2026-12-01T02:00:00Z'), 'a');
    const r = applyRemember('preferences', m.memory, { add: null, drop: 5 }, at('2026-12-02T02:00:00Z'), 'b');
    expect(r.memory.lines).toHaveLength(1);
    expect(rememberReply('preferences', r)).toBe('「偏好」里没有这一条，没有改动。');
  });

  it('the same text again moves to the top instead of a second line', () => {
    let m = applyRemember('preferences', null, add('早上别发长消息'), at('2026-12-01T02:00:00Z'), 'a').memory;
    m = applyRemember('preferences', m, add('晚上十点后别找我'), at('2026-12-02T02:00:00Z'), 'b').memory;
    m = applyRemember('preferences', m, add('早上别发长消息'), at('2026-12-03T02:00:00Z'), 'c').memory;
    expect(m.lines.map((l) => [l.id, l.text])).toEqual([
      ['a', '早上别发长消息'],
      ['b', '晚上十点后别找我'],
    ]);
  });

  it('近况 expires after 14 days; the other files do not', () => {
    const old = at('2026-11-01T02:00:00Z');
    const now = at('2026-11-20T02:00:00Z');
    const s = applyRemember('status', null, add('期中周'), old, 'a').memory;
    const o = applyRemember('open_loops', null, add('等快递'), old, 'a').memory;
    expect(judgmentMemoryBody('status', s, now)).toBe('');
    expect(judgmentMemoryBody('open_loops', o, now)).toContain('等快递');
    expect(applyRemember('status', s, add('期末周'), now, 'b').memory.lines.map((l) => l.text)).toEqual([
      '期末周',
    ]);
  });

  it('keeps at most the cap, newest first', () => {
    let m = null;
    for (let i = 0; i < 12; i++)
      m = applyRemember('status', m, add(`第 ${i} 条`), new Date(Date.UTC(2026, 11, 1, i)), `id${i}`).memory;
    expect(m?.lines).toHaveLength(10);
    expect(m?.lines[0]?.text).toBe('第 11 条');
  });

  it('validates the arguments: a file, and something to add or drop', () => {
    expect(rememberArgsSchema.safeParse({ file: 'status', add: '  期末周  ', drop: null }).data).toEqual({
      file: 'status',
      add: '期末周',
      drop: null,
    });
    expect(rememberArgsSchema.safeParse({ file: 'status', add: null, drop: null }).success).toBe(false);
    expect(rememberArgsSchema.safeParse({ file: 'coffee', add: 'x', drop: null }).success).toBe(false);
  });
});
