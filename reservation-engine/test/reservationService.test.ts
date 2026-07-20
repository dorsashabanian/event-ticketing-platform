import RedisMock from "ioredis-mock";
import { RedisLockService } from "../src/lock/RedisLockService";
import { InMemoryReservationRepository } from "../src/repositories/InMemoryReservationRepository";
import { ReservationService } from "../src/services/ReservationService";
import { SeatUnavailableError } from "../src/domain/types";

function buildService(ttlMs = 1000) {
  const redis = new RedisMock();
  const lockService = new RedisLockService(redis as any);
  const repository = new InMemoryReservationRepository();
  const service = new ReservationService(lockService, repository, ttlMs);
  return { service, lockService, repository };
}

describe("ReservationService — concurrency safety (Risk R1: double booking)", () => {
  it("only lets ONE of many concurrent requests win the same seat", async () => {
    const { service } = buildService();
    const eventId = "event-1";
    const seatId = "A1";

    // Simulate 50 buyers hitting the same seat at the exact same instant.
    const attempts = Array.from({ length: 50 }, (_, i) =>
      service.createReservation(`user-${i}`, eventId, [seatId])
    );

    const results = await Promise.allSettled(attempts);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(49);
    for (const r of rejected as PromiseRejectedResult[]) {
      expect(r.reason).toBeInstanceOf(SeatUnavailableError);
    }
  });

  it("rolls back partially-locked seats when one seat in the batch is unavailable", async () => {
    const { service, lockService } = buildService();
    const eventId = "event-1";

    // Seat B2 is already taken by someone else.
    await lockService.lockSeats(eventId, ["B2"], "other-owner", 5000);

    await expect(
      service.createReservation("user-x", eventId, ["B1", "B2", "B3"])
    ).rejects.toBeInstanceOf(SeatUnavailableError);

    // B1 and B3 must have been released again, not left dangling.
    expect(await lockService.isLocked(eventId, "B1")).toBe(false);
    expect(await lockService.isLocked(eventId, "B3")).toBe(false);
  });

  it("releases the lock and marks the reservation CONFIRMED on success", async () => {
    const { service, lockService } = buildService();
    const reservation = await service.createReservation("user-1", "event-1", ["C1"]);

    const confirmed = await service.confirmReservation(reservation.id);

    expect(confirmed.status).toBe("CONFIRMED");
    expect(await lockService.isLocked("event-1", "C1")).toBe(false);
  });

  it("compensates correctly: cancelling releases the seat back to the pool", async () => {
    const { service } = buildService();
    const reservation = await service.createReservation("user-1", "event-1", ["D1"]);

    await service.cancelReservation(reservation.id, "CANCELLED");

    // The seat should now be lockable again by a different buyer.
    const next = await service.createReservation("user-2", "event-1", ["D1"]);
    expect(next.status).toBe("PENDING");
  });

  it("sweeper flips expired PENDING reservations without touching CONFIRMED ones", async () => {
    const { service } = buildService(10); // 10ms TTL for a fast test
    const expiring = await service.createReservation("user-1", "event-1", ["E1"]);
    const confirming = await service.createReservation("user-2", "event-1", ["E2"]);
    await service.confirmReservation(confirming.id);

    await new Promise((resolve) => setTimeout(resolve, 20));
    const sweptCount = await service.sweepExpiredReservations();

    expect(sweptCount).toBe(1);
    expect((await service.getReservation(expiring.id)).status).toBe("EXPIRED");
    expect((await service.getReservation(confirming.id)).status).toBe("CONFIRMED");
  });
});
