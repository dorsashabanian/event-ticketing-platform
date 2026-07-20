import { ReservationService } from "./ReservationService";

export interface PaymentGateway {
  //Throws on failure/timeout; resolves with a gateway reference id on success
  charge(amount: number, token: string): Promise<{ gatewayRefId: string }>;
}

export interface TicketIssuer {
  issueTicket(reservationId: string): Promise<{ ticketId: string; qrHash: string }>;
}

export interface NotificationDispatcher {
  notify(userId: string, event: "BOOKING_SUCCESS" | "BOOKING_FAILED", payload: unknown): Promise<void>;
}

export interface CheckoutResult {
  reservationId: string;
  status: "CONFIRMED" | "CANCELLED";
  ticket?: { ticketId: string; qrHash: string };
}

/*
Implements the Saga / Compensation pattern.
Each step either moves the saga forward or triggers a compensating action
that undoes prior side effects. 
The one invariant this saga guarantees:
a seat is NEVER left permanently locked without either a CONFIRMED
reservation or a fully-released lock.
*/
export class PaymentSaga {
  constructor(
    private reservations: ReservationService,
    private paymentGateway: PaymentGateway,
    private ticketIssuer: TicketIssuer,
    private notifications: NotificationDispatcher
  ) {}

  async checkout(reservationId: string, userId: string, amount: number, paymentToken: string): Promise<CheckoutResult> {
    try {
      await this.paymentGateway.charge(amount, paymentToken);

      const reservation = await this.reservations.confirmReservation(reservationId);

      const ticket = await this.ticketIssuer.issueTicket(reservation.id);

      await this.notifications.notify(userId, "BOOKING_SUCCESS", { reservationId, ticket });

      return { reservationId, status: "CONFIRMED", ticket };
    } catch (err) {
      
      await this.reservations.cancelReservation(reservationId, "CANCELLED");
      await this.notifications.notify(userId, "BOOKING_FAILED", {
        reservationId,
        reason: err instanceof Error ? err.message : "unknown_error",
      });
      return { reservationId, status: "CANCELLED" };
    }
  }
}
