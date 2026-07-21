import type { DeadLetter, EventRecord, QueueStats, Reservation, Sector, Ticket, User, Venue } from "./types";

const API_ROOT = "/api";

export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

function getErrorMessage(body: unknown): string {
  if (body && typeof body === "object" && "error" in body) {
    const error = (body as { error: unknown }).error;
    if (typeof error === "string") return error;
    if (error && typeof error === "object" && "message" in error) return String(error.message);
  }
  return "The request could not be completed.";
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = sessionStorage.getItem("accessToken");
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("x-correlation-id", crypto.randomUUID());
  if (init.body) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_ROOT}${path}`, { ...init, headers });
  const body = response.status === 204 ? undefined : await response.json().catch(() => undefined);
  if (!response.ok) throw new ApiError(response.status, getErrorMessage(body), body);
  return body as T;
}

export const authApi = {
  register: (email: string, password: string) =>
    api<User>("/identity/auth/register", { method: "POST", body: JSON.stringify({ email, password }) }),
  login: (email: string, password: string) =>
    api<{ accessToken: string; expiresInSeconds: number }>("/identity/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  me: () => api<User>("/identity/auth/me"),
};

export function searchEvents(params: URLSearchParams) {
  return api<{ results: EventRecord[]; total: number }>(`/catalog/events?${params.toString()}`);
}

export const eventApi = {
  get: (id: string) => api<EventRecord>(`/catalog/events/${id}`),
  create: (event: Omit<EventRecord, "id">) =>
    api<EventRecord>("/catalog/events", { method: "POST", body: JSON.stringify(event) }),
};

export const adminApi = {
  venues: () => api<Venue[]>("/catalog/venues"),
  createVenue: (venue: { name: string; address: string; city: string; sectors: Sector[] }) =>
    api<Venue>("/catalog/venues", { method: "POST", body: JSON.stringify(venue) }),
  updateSectors: (venueId: string, sectors: Sector[]) =>
    api<Venue>(`/catalog/venues/${venueId}/sectors`, { method: "PUT", body: JSON.stringify({ sectors }) }),
  queueStats: (eventId: string) => api<QueueStats>(`/waiting-room/events/${eventId}/waiting-room/stats`),
  validateTicket: (ticketId: string, qrHash: string) =>
    api<{ valid: boolean; reason?: string }>(`/tickets/${ticketId}/validate`, { method: "POST", body: JSON.stringify({ qrHash }) }),
  redeemTicket: (ticketId: string, qrHash: string) =>
    api<{ redeemed: boolean; redeemedAt: number }>(`/tickets/${ticketId}/redeem`, { method: "POST", body: JSON.stringify({ qrHash }) }),
  deadLetters: () => api<DeadLetter[]>("/notifications/dead-letters"),
  sendNotification: (userId: string, event: "BOOKING_SUCCESS" | "BOOKING_FAILED", payload: unknown) =>
    api<{ id: string; delivered: boolean; attempts: number; channel: string }>("/notifications/notify", {
      method: "POST",
      body: JSON.stringify({ userId, event, payload }),
    }),
};

export const waitingRoomApi = {
  join: (eventId: string, userId: string) =>
    api<{ queueId: string; status: "WAITING" | "ADMITTED" | "EXPIRED"; position?: number; admissionToken?: string }>(
      `/waiting-room/events/${eventId}/waiting-room/join`,
      { method: "POST", body: JSON.stringify({ userId }) },
    ),
  status: (eventId: string, queueId: string) =>
    api<{ status: "WAITING" | "ADMITTED" | "EXPIRED"; position?: number; admissionToken?: string }>(
      `/waiting-room/events/${eventId}/waiting-room/${queueId}`,
    ),
};

export const reservationApi = {
  create: (eventId: string, userId: string, seatIds: string[]) =>
    api<Reservation>(`/reservations/events/${eventId}/reservations`, {
      method: "POST",
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ userId, seatIds }),
    }),
  get: (id: string) => api<Reservation>(`/reservations/reservations/${id}`),
  cancel: (id: string) => api<Reservation>(`/reservations/reservations/${id}/cancel`, { method: "POST" }),
};

export const checkoutApi = {
  checkout: (reservation: Reservation, amount: number, paymentToken: string) =>
    api<{ reservationId: string; status: "CONFIRMED" | "CANCELLED"; ticketId?: string; qrHash?: string; failureReason?: string }>(
      "/billing/checkout",
      {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({
          reservationId: reservation.id,
          userId: reservation.userId,
          eventId: reservation.eventId,
          amount,
          paymentToken,
        }),
      },
    ),
};

export function saveTicket(ticket: Ticket) {
  const tickets = getSavedTickets().filter((item) => item.ticketId !== ticket.ticketId);
  localStorage.setItem("tickets", JSON.stringify([ticket, ...tickets]));
}

export function getSavedTickets(): Ticket[] {
  try {
    return JSON.parse(localStorage.getItem("tickets") ?? "[]") as Ticket[];
  } catch {
    return [];
  }
}
