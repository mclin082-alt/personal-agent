/**
 * In-memory fixed-window rate limiter (ADR 0013 §5). Enough for the pilot's single api process;
 * counters reset on restart. Move to a shared store if the api ever runs as several processes.
 */
export interface RateLimitRule {
  readonly limit: number;
  readonly windowMs: number;
}

export class RateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly rule: RateLimitRule,
    private readonly now: () => number = Date.now,
  ) {}

  /** True if the key is already at its limit (does not count a hit). */
  isLimited(key: string): boolean {
    const entry = this.current(key);
    return entry !== undefined && entry.count >= this.rule.limit;
  }

  hit(key: string): void {
    const entry = this.current(key);
    if (entry) entry.count += 1;
    else this.hits.set(key, { count: 1, resetAt: this.now() + this.rule.windowMs });
    if (this.hits.size > 10_000) this.sweep();
  }

  reset(key: string): void {
    this.hits.delete(key);
  }

  private current(key: string) {
    const entry = this.hits.get(key);
    if (entry && entry.resetAt <= this.now()) {
      this.hits.delete(key);
      return undefined;
    }
    return entry;
  }

  private sweep(): void {
    const t = this.now();
    for (const [k, v] of this.hits) if (v.resetAt <= t) this.hits.delete(k);
  }
}

export interface IdentityRateLimits {
  /** Failed logins per normalized login name. */
  readonly loginPerIdentifier: RateLimitRule;
  /** All login attempts per client IP. */
  readonly loginPerIp: RateLimitRule;
  /** Registration and password-reset attempts per client IP. */
  readonly registerPerIp: RateLimitRule;
}

const MINUTE = 60_000;
export const DEFAULT_RATE_LIMITS: IdentityRateLimits = {
  loginPerIdentifier: { limit: 5, windowMs: 15 * MINUTE },
  loginPerIp: { limit: 30, windowMs: 15 * MINUTE },
  // 30, not 10 (ADR 0029): students arriving from one post often share a campus or carrier NAT address.
  registerPerIp: { limit: 30, windowMs: 60 * MINUTE },
};
