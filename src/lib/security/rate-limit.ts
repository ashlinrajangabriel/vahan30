/**
 * In-memory token bucket. Valid for a single process only; use Redis when
 * running more than one copy of the app.
 */
export class TokenBucket {
  private buckets = new Map<string, { tokens: number; at: number }>();
  private capacity: number;
  private perMs: number;
  private maxKeys: number;

  constructor(capacity: number, windowMs: number, maxKeys = 50_000) {
    this.capacity = capacity;
    this.perMs = capacity / windowMs;
    this.maxKeys = maxKeys;
  }

  take(key: string, now = Date.now()): { ok: boolean; retryAfter: number } {
    const prev = this.buckets.get(key);
    const tokens = prev ? Math.min(this.capacity, prev.tokens + (now - prev.at) * this.perMs) : this.capacity;
    const ok = tokens >= 1;
    this.buckets.delete(key);
    this.buckets.set(key, { tokens: ok ? tokens - 1 : tokens, at: now });
    // Bound memory: drop the least recently seen key.
    if (this.buckets.size > this.maxKeys) this.buckets.delete(this.buckets.keys().next().value!);
    return { ok, retryAfter: ok ? 0 : Math.ceil((1 - tokens) / this.perMs / 1000) };
  }
}
