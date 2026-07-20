export interface ReservationClient {
  confirm(reservationId: string): Promise<void>;
  cancel(reservationId: string): Promise<void>;
}

export interface TicketClient {
  issue(reservationId: string): Promise<{ ticketId: string; qrHash: string }>;
}

export interface NotificationClient {
  notify(userId: string, event: "BOOKING_SUCCESS" | "BOOKING_FAILED", payload: unknown): Promise<void>;
}

//Thin fetch wrappers around the other services' REST APIs
export class HttpReservationClient implements ReservationClient {
  constructor(private baseUrl: string) {}

  async confirm(reservationId: string): Promise<void> {
    const res = await fetch(`${this.baseUrl}/reservations/${reservationId}/confirm`, { method: "POST" });
    if (!res.ok) throw new Error(`reservation confirm failed: ${res.status}`);
  }

  async cancel(reservationId: string): Promise<void> {
    const res = await fetch(`${this.baseUrl}/reservations/${reservationId}/cancel`, { method: "POST" });
    if (!res.ok) throw new Error(`reservation cancel failed: ${res.status}`);
  }
}

export class HttpTicketClient implements TicketClient {
  constructor(private baseUrl: string) {}

  async issue(reservationId: string): Promise<{ ticketId: string; qrHash: string }> {
    const res = await fetch(`${this.baseUrl}/tickets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reservationId }),
    });
    if (!res.ok) throw new Error(`ticket issuance failed: ${res.status}`);
    return res.json();
  }
}

export class HttpNotificationClient implements NotificationClient {
  constructor(private baseUrl: string) {}

  async notify(userId: string, event: "BOOKING_SUCCESS" | "BOOKING_FAILED", payload: unknown): Promise<void> {
    
    //publish to the broker in production
    await fetch(`${this.baseUrl}/notify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, event, payload }),
    }).catch((err) => console.error("notification dispatch failed (non-fatal)", err));
  }
}
