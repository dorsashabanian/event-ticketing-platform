export type Role = "BUYER" | "ORGANIZER" | "ADMIN";

export interface User {
  id: string;
  email: string;
  role: Role;
}

export interface EventRecord {
  id: string;
  title: string;
  category: string;
  city: string;
  venueId: string;
  startsAt: number;
  minPrice: number;
  availableSeats: number;
  status: "DRAFT" | "PUBLISHED";
  pricingBySector?: Record<string, number>;
}

export interface Sector {
  name: string;
  rows: number;
  seatsPerRow: number;
}

export interface Venue {
  id: string;
  name: string;
  address: string;
  city: string;
  sectors: Sector[];
  createdAt: number;
}

export interface QueueStats {
  waiting: number;
  admitted: number;
  capacity: number;
}

export interface DeadLetter {
  id: string;
  userId: string;
  event: "BOOKING_SUCCESS" | "BOOKING_FAILED";
  payload: unknown;
  attempts: number;
  lastError: string;
  failedAt: number;
}

export interface Reservation {
  id: string;
  userId: string;
  eventId: string;
  seatIds: string[];
  status: "PENDING" | "CONFIRMED" | "EXPIRED" | "CANCELLED";
  createdAt: number;
  expiresAt: number;
}

export interface Ticket {
  ticketId: string;
  reservationId: string;
  qrHash: string;
  eventId?: string;
  issuedAt?: number;
}
