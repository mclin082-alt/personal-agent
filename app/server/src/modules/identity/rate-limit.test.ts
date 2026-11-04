import { describe, expect, it } from 'vitest';
import { RateLimiter } from './rate-limit.ts';

describe('RateLimiter', () => {
  it('limits per key within a window and resets after it', () => {
    let t = 0;
    const rl = new RateLimiter({ limit: 2, windowMs: 1_000 }, () => t);
    rl.hit('a');
    expect(rl.isLimited('a')).toBe(false);
    rl.hit('a');
    expect(rl.isLimited('a')).toBe(true);
    expect(rl.isLimited('b')).toBe(false);
    t = 1_000;
    expect(rl.isLimited('a')).toBe(false);
    rl.hit('a');
    rl.hit('a');
    rl.reset('a');
    expect(rl.isLimited('a')).toBe(false);
  });
});
