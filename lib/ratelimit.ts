// A brake on how often one visitor can ask for a photo reading.
//
// It lives in the memory of one server instance, so it is a speed bump, not a
// wall: it stops a loop or a curious script from burning through the AI
// allowance. The hard stop is the spending limit on the AI account itself.

interface Window { limit: number; ms: number }
export interface Verdict { ok: boolean; retryAfter: number }

export class RateLimiter {
  private hits = new Map<string, number[]>();
  private lastSweep = 0;
  constructor(private windows: Window[], private maxKeys = 5000) {}

  check(key: string, now = Date.now()): Verdict {
    const longest = Math.max(...this.windows.map((w) => w.ms));
    if (now - this.lastSweep > 60_000 || this.hits.size > this.maxKeys) this.sweep(now, longest);
    const times = (this.hits.get(key) ?? []).filter((t) => now - t < longest);
    for (const w of this.windows) {
      const inWindow = times.filter((t) => now - t < w.ms);
      if (inWindow.length >= w.limit) {
        this.hits.set(key, times);
        return { ok: false, retryAfter: Math.max(1, Math.ceil((inWindow[0] + w.ms - now) / 1000)) };
      }
    }
    times.push(now);
    this.hits.set(key, times);
    return { ok: true, retryAfter: 0 };
  }

  private sweep(now: number, longest: number) {
    this.lastSweep = now;
    for (const [key, times] of this.hits) {
      const fresh = times.filter((t) => now - t < longest);
      if (fresh.length) this.hits.set(key, fresh);
      else this.hits.delete(key);
    }
    // Still too many keys: drop the oldest ones rather than grow without end.
    if (this.hits.size > this.maxKeys) {
      const extra = this.hits.size - this.maxKeys;
      let i = 0;
      for (const key of this.hits.keys()) { if (i++ >= extra) break; this.hits.delete(key); }
    }
  }
}
