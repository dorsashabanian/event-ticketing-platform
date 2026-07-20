import type Redis from "ioredis";
import { SeatUnavailableError } from "../domain/types";

/*
 Concurrency-safe seat locking built on Redis.

 Design notes (see Risk Analysis R1 - double booking):
  - Acquiring a lock uses `SET key value NX PX ttl`, which is atomic in Redis:
    only the FIRST caller among concurrent requests for the same seat succeeds.
  - Each lock is tagged with a random `fencingToken` owned by the caller, so a
     release/extend can never accidentally clear someone else's lock. 
     Release is done via a Lua script so the
     check-then-delete is also atomic.
  - TTL guarantees that if a user abandons checkout or the process crashes,
     the seat is automatically returned to the pool without any manual cleanup.
 
 */

const RELEASE_SCRIPT = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
else
  return 0
end
`;

const EXTEND_SCRIPT = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("PEXPIRE", KEYS[1], ARGV[2])
else
  return 0
end
`;

export interface AcquiredLock {
  seatId: string;
  fencingToken: string;
}

export class RedisLockService {
  constructor(private redis: Redis, private keyPrefix = "lock:seat:") {}

  private key(eventId: string, seatId: string): string {
    return `${this.keyPrefix}${eventId}:${seatId}`;
  }

  /*
  Attempts to lock a set of seats atomically-per-seat. If ANY seat in the
  batch is unavailable, all seats successfully locked so far in this call
  are rolled back before throwing, so callers never end up holding a
  partial, unusable set of seats.
  */
  async lockSeats(
    eventId: string,
    seatIds: string[],
    fencingToken: string,
    ttlMs: number
  ): Promise<AcquiredLock[]> {
    const acquired: AcquiredLock[] = [];
    try {
      for (const seatId of seatIds) {
        const key = this.key(eventId, seatId);
        // NX = only set if not exists, PX = TTL in milliseconds. Atomic.
        const result = await this.redis.set(key, fencingToken, "PX", ttlMs, "NX");
        if (result !== "OK") {
          throw new SeatUnavailableError(seatId);
        }
        acquired.push({ seatId, fencingToken });
      }
      return acquired;
    } catch (err) {
      // Compensate: release everything we managed to lock in this batch.
      await Promise.all(
        acquired.map((lock) => this.releaseSeat(eventId, lock.seatId, fencingToken))
      );
      throw err;
    }
  }

  // Atomically releases a seat lock only if the caller still owns it
  async releaseSeat(eventId: string, seatId: string, fencingToken: string): Promise<boolean> {
    const key = this.key(eventId, seatId);
    const result = await this.redis.eval(RELEASE_SCRIPT, 1, key, fencingToken);
    return result === 1;
  }

  async releaseSeats(eventId: string, seatIds: string[], fencingToken: string): Promise<void> {
    await Promise.all(seatIds.map((seatId) => this.releaseSeat(eventId, seatId, fencingToken)));
  }

  // Extends the TTL of a still-held lock, e.g. while the user is mid-checkout
  async extendSeat(eventId: string, seatId: string, fencingToken: string, ttlMs: number): Promise<boolean> {
    const key = this.key(eventId, seatId);
    const result = await this.redis.eval(EXTEND_SCRIPT, 1, key, fencingToken, String(ttlMs));
    return result === 1;
  }

  async isLocked(eventId: string, seatId: string): Promise<boolean> {
    const key = this.key(eventId, seatId);
    return (await this.redis.exists(key)) === 1;
  }
}
