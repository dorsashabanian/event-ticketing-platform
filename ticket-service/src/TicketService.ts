import { v4 as uuid } from "uuid";
import { createHmac } from "crypto";

export interface Ticket {
  id: string;
  reservationId: string;
  qrHash: string;
  issuedAt: number;
  redeemedAt: number | null;
}

export class TicketAlreadyIssuedError extends Error {
  constructor(reservationId: string) {
    super(`A ticket was already issued for reservation ${reservationId}`);
    this.name = "TicketAlreadyIssuedError";
  }
}

export class TicketNotFoundError extends Error {
  constructor(id: string) {
    super(`Ticket ${id} not found`);
    this.name = "TicketNotFoundError";
  }
}

export class TicketAlreadyRedeemedError extends Error {
  constructor(id: string) {
    super(`Ticket ${id} was already redeemed`);
    this.name = "TicketAlreadyRedeemedError";
  }
}

/**
 * Ticket Issuance domain. The QR "hash" is an HMAC over the ticket id and
 * reservation id, so a door scanner can verify authenticity offline without
 * calling back to this service for every scan (only the final "already
 * redeemed" check needs a live lookup).
 */
export class TicketService {
  private tickets = new Map<string, Ticket>();
  private byReservation = new Map<string, string>(); // reservationId -> ticketId

  constructor(private hmacSecret: string) {}

  private sign(ticketId: string, reservationId: string): string {
    return createHmac("sha256", this.hmacSecret).update(`${ticketId}:${reservationId}`).digest("hex");
  }

  /** Idempotent: calling twice for the same reservation returns the same ticket rather than erroring,
   *  since network retries after a confirmed booking are expected (see Billing Saga notes). */
  async issue(reservationId: string): Promise<Ticket> {
    const existingId = this.byReservation.get(reservationId);
    if (existingId) {
      return this.tickets.get(existingId)!;
    }

    const id = uuid();
    const ticket: Ticket = {
      id,
      reservationId,
      qrHash: this.sign(id, reservationId),
      issuedAt: Date.now(),
      redeemedAt: null,
    };
    this.tickets.set(id, ticket);
    this.byReservation.set(reservationId, id);
    return ticket;
  }

  /** Verifies the QR hash matches (tamper check) without mutating redemption state. */
  async validate(ticketId: string, qrHash: string): Promise<{ valid: boolean; reason?: string }> {
    const ticket = this.tickets.get(ticketId);
    if (!ticket) return { valid: false, reason: "not_found" };
    if (ticket.qrHash !== qrHash) return { valid: false, reason: "hash_mismatch" };
    if (ticket.redeemedAt) return { valid: false, reason: "already_redeemed" };
    return { valid: true };
  }

  /* Door-scanner check-in: validates AND marks the ticket as used, atomically for this in-memory store. */
  async redeem(ticketId: string, qrHash: string): Promise<Ticket> {
    const ticket = this.tickets.get(ticketId);
    if (!ticket) throw new TicketNotFoundError(ticketId);
    if (ticket.qrHash !== qrHash) throw new Error("hash_mismatch");
    if (ticket.redeemedAt) throw new TicketAlreadyRedeemedError(ticketId);

    ticket.redeemedAt = Date.now();
    return ticket;
  }
}
