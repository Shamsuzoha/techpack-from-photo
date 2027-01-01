import { describe, expect, it } from 'vitest';
import { RateLimiter } from '@/lib/ratelimit';

describe('rate limiter', () => {
  it('lets a visitor through up to the limit, then says how long to wait', () => {
    const limiter = new RateLimiter([{ limit: 3, ms: 60_000 }]);
    const t = 1_000_000;
    expect(limiter.check('a', t).ok).toBe(true);
    expect(limiter.check('a', t + 1000).ok).toBe(true);
    expect(limiter.check('a', t + 2000).ok).toBe(true);
    const blocked = limiter.check('a', t + 3000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfter).toBe(57);
  });

  it('counts each visitor apart', () => {
    const limiter = new RateLimiter([{ limit: 1, ms: 60_000 }]);
    expect(limiter.check('a', 0).ok).toBe(true);
    expect(limiter.check('b', 0).ok).toBe(true);
    expect(limiter.check('a', 1).ok).toBe(false);
  });

  it('opens again when the window has passed', () => {
    const limiter = new RateLimiter([{ limit: 1, ms: 60_000 }]);
    expect(limiter.check('a', 0).ok).toBe(true);
    expect(limiter.check('a', 59_999).ok).toBe(false);
    expect(limiter.check('a', 60_000).ok).toBe(true);
  });

  it('does not count a refused request against the visitor', () => {
    const limiter = new RateLimiter([{ limit: 1, ms: 60_000 }]);
    limiter.check('a', 0);
    for (let i = 1; i < 50; i++) limiter.check('a', i * 100);
    expect(limiter.check('a', 60_000).ok).toBe(true);
  });

  it('applies a short and a long window together', () => {
    const limiter = new RateLimiter([{ limit: 2, ms: 1000 }, { limit: 3, ms: 100_000 }]);
    expect(limiter.check('a', 0).ok).toBe(true);
    expect(limiter.check('a', 1).ok).toBe(true);
    expect(limiter.check('a', 2).ok).toBe(false); // short window
    expect(limiter.check('a', 2000).ok).toBe(true);
    const day = limiter.check('a', 4000);
    expect(day.ok).toBe(false); // long window
    expect(day.retryAfter).toBe(96);
  });

  it('forgets old visitors instead of growing without end', () => {
    const limiter = new RateLimiter([{ limit: 1, ms: 1000 }], 100);
    for (let i = 0; i < 1000; i++) limiter.check(`visitor-${i}`, i);
    const size = (limiter as unknown as { hits: Map<string, number[]> }).hits.size;
    expect(size).toBeLessThanOrEqual(102);
  });
});
