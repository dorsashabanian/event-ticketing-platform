import { RateLimiter } from "../src/RateLimiter";

describe("RateLimiter (token bucket)", () => {
  it("allows requests up to capacity, then rejects", () => {
    const limiter = new RateLimiter({ capacity: 3, refillPerSecond: 0 });
    expect(limiter.tryConsume("user-1")).toBe(true);
    expect(limiter.tryConsume("user-1")).toBe(true);
    expect(limiter.tryConsume("user-1")).toBe(true);
    expect(limiter.tryConsume("user-1")).toBe(false);
  });

  it("tracks separate buckets per key", () => {
    const limiter = new RateLimiter({ capacity: 1, refillPerSecond: 0 });
    expect(limiter.tryConsume("user-1")).toBe(true);
    expect(limiter.tryConsume("user-2")).toBe(true);
    expect(limiter.tryConsume("user-1")).toBe(false);
    expect(limiter.tryConsume("user-2")).toBe(false);
  });

  it("refills tokens over time", async () => {
    const limiter = new RateLimiter({ capacity: 1, refillPerSecond: 100 }); // fast refill for test speed
    expect(limiter.tryConsume("user-1")).toBe(true);
    expect(limiter.tryConsume("user-1")).toBe(false);

    await new Promise((resolve) => setTimeout(resolve, 20)); // ~2 tokens worth

    expect(limiter.tryConsume("user-1")).toBe(true);
  });

  it("never exceeds capacity even after a long idle period", async () => {
    const limiter = new RateLimiter({ capacity: 2, refillPerSecond: 1000 });
    limiter.tryConsume("user-1");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(limiter.peek("user-1")).toBeLessThanOrEqual(2);
  });
});
