import { v4 as uuid } from "uuid";
import { RedisLockService } from "../lock/RedisLockService";
import { InMemoryReservationRepository } from "../repositories/InMemoryReservationRepository";
import { Reservation, ReservationNotFoundError } from "../domain/types";
import { StatusBroadcaster } from "../realtime/StatusBroadcaster";

const DEFAULT_TTL_MS = 10 * 60 * 1000; // 10 minutes, per Product Vision KPI

export class ReservationService {
  constructor(
    private lockService: RedisLockService,
    private repository: InMemoryReservationRepository,
    private ttlMs: number = DEFAULT_TTL_MS,
    private broadcaster?: StatusBroadcaster
  ) {}

  private publish(reservation: Reservation): void {
    this.broadcaster?.publish({
      reservationId: reservation.id,
      eventId: reservation.eventId,
      status: reservation.status,
      at: Date.now(),
    });
  }

  /*
  Atomically locks every requested seat in Redis, then persists a PENDING
  reservation. If locking fails for any seat, nothing is persisted and the
  caller receives a SeatUnavailableError
  */
  async createReservation(userId: string, eventId: string, seatIds: string[]): Promise<Reservation> {
    const reservationId = uuid();
    const fencingToken = reservationId; // reservation owns its own locks

    await this.lockService.lockSeats(eventId, seatIds, fencingToken, this.ttlMs);

    const now = Date.now();
    const reservation: Reservation = {
      id: reservationId,
      userId,
      eventId,
      seatIds,
      status: "PENDING",
      createdAt: now,
      expiresAt: now + this.ttlMs,
    };
    await this.repository.save(reservation);
    this.publish(reservation);
    return reservation;
  }

  /*
  Releasing the Redis lock here is intentional even though the seat is now
  BOOKED — the lock's only job was to prevent concurrent access during the
  PENDING window; permanent booked-state lives in the reservation record.
  */
  async confirmReservation(reservationId: string): Promise<Reservation> {
    const reservation = await this.repository.findById(reservationId);
    await this.lockService.releaseSeats(reservation.eventId, reservation.seatIds, reservationId);
    const updated = await this.repository.update(reservationId, { status: "CONFIRMED" });
    this.publish(updated);
    return updated;
  }

  /*
  payment failed or the user timed out
  Always safe to call even if the lock already expired on its
  own; releaseSeats is a no-op for keys that no longer exist or are no
  longer owned by this reservation.
  */
  async cancelReservation(reservationId: string, reason: "CANCELLED" | "EXPIRED" = "CANCELLED"): Promise<Reservation> {
    const reservation = await this.repository.findById(reservationId);
    await this.lockService.releaseSeats(reservation.eventId, reservation.seatIds, reservationId);
    const updated = await this.repository.update(reservationId, { status: reason });
    this.publish(updated);
    return updated;
  }

  async getReservation(reservationId: string): Promise<Reservation> {
    return this.repository.findById(reservationId);
  }

  /*
  Background sweeper (run on an interval / cron). Even though Redis TTL
  already frees the seat automatically, the Postgres record also needs its
  status flipped so reporting/analytics reflect reality (Redis and
  Postgres are two sources of truth that must stay in sync — see Risk R4).
  */
  async sweepExpiredReservations(): Promise<number> {
    const expired = await this.repository.findExpiredPending(Date.now());
    for (const r of expired) {
      await this.cancelReservation(r.id, "EXPIRED");
    }
    return expired.length;
  }
}

export { ReservationNotFoundError };
