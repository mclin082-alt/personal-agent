import { describe, expect, it } from 'vitest';
import { addCoffeeOrder, coffeeMemoryBody, usualCoffee } from './memory.ts';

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
