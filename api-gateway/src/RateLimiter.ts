export interface RateLimiterOptions {
  capacity: number;     // max tokens (burst size)
  refillPerSecond: number; // tokens added per second
}

interface Bucket {
  tokens: number;
  lastRefillMs: number;
}

/*
 Per-key token-bucket rate limiter — protects backend services from being
 overwhelmed during flash-sale traffic spikes (Risk R2), independent of
 (and layered in front of) the Virtual Waiting Room's admission control.
 The Waiting Room paces (how many users are actively checking out); this
 limiter caps how many requests per second any single key (IP or userId)
 may issue, which also protects unauthenticated endpoints like search.
 */
export class RateLimiter {
  private buckets = new Map<string, Bucket>();

  constructor(private options: RateLimiterOptions) {}

  // Returns true if the request is allowed, false if it should be rejected (429).
  tryConsume(key: string, cost = 1): boolean {
    const now = Date.now();
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { tokens: this.options.capacity, lastRefillMs: now };
      this.buckets.set(key, bucket);
    }

    const elapsedSeconds = (now - bucket.lastRefillMs) / 1000;
    bucket.tokens = Math.min(this.options.capacity, bucket.tokens + elapsedSeconds * this.options.refillPerSecond);
    bucket.lastRefillMs = now;

    if (bucket.tokens < cost) {
      return false;
    }
    bucket.tokens -= cost;
    return true;
  }

  //how many tokens a key currently has left
  peek(key: string): number {
    return this.buckets.get(key)?.tokens ?? this.options.capacity;
  }
}
