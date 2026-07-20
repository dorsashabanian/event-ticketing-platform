import { Reservation, ReservationNotFoundError } from "../domain/types";

/**
Stand-in for a PostgreSQL-backed repository
Swap this implementation for one using pg/Prisma/TypeORM against the
`reservations` table without touching ReservationService's contract.
*/
export class InMemoryReservationRepository {
  private store = new Map<string, Reservation>();

  async save(reservation: Reservation): Promise<void> {
    this.store.set(reservation.id, { ...reservation });
  }

  async findById(id: string): Promise<Reservation> {
    const found = this.store.get(id);
    if (!found) throw new ReservationNotFoundError(id);
    return { ...found };
  }

  async update(id: string, patch: Partial<Reservation>): Promise<Reservation> {
    const current = await this.findById(id);
    const updated = { ...current, ...patch };
    this.store.set(id, updated);
    return { ...updated };
  }

  // Used by a background sweeper to find reservations whose TTL has elapsed
  async findExpiredPending(now: number): Promise<Reservation[]> {
    return [...this.store.values()].filter(
      (r) => r.status === "PENDING" && r.expiresAt <= now
    );
  }
}
