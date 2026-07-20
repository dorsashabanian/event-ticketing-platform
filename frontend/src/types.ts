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
