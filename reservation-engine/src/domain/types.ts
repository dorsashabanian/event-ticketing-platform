export type SeatState = "AVAILABLE" | "LOCKED" | "BOOKED";

export interface Seat {
  id: string;
  eventId: string;
  sector: string;
  row: number;
  number: number;
  state: SeatState;
}

export type ReservationStatus =
  | "PENDING"      // seats locked, awaiting payment
  | "CONFIRMED"    // payment succeeded, seats booked
  | "EXPIRED"      // TTL elapsed, seats released automatically
  | "CANCELLED";   // payment failed / user cancelled, compensated

export interface Reservation {
  id: string;
  userId: string;
  eventId: string;
  seatIds: string[];
  status: ReservationStatus;
  createdAt: number;
  expiresAt: number; // epoch ms - mirrors the Redis lock TTL
}

export class SeatUnavailableError extends Error {
  constructor(public seatId: string) {
    super(`Seat ${seatId} is not available (already locked or booked)`);
    this.name = "SeatUnavailableError";
  }
}

export class ReservationNotFoundError extends Error {
  constructor(public reservationId: string) {
    super(`Reservation ${reservationId} not found`);
    this.name = "ReservationNotFoundError";
  }
}
