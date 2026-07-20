import { PaymentGateway } from "./MockPaymentGateway";
import { ReservationClient, TicketClient, NotificationClient } from "./clients";
import { CheckoutRequest, CheckoutResult } from "./types";

/*
This is the Billing domain's saga — note it talks to Reservation and Ticket
only through their public HTTP contracts (ReservationClient/TicketClient),
never their internals, keeping the domains decoupled per the Component
Diagram's bounded-context boundaries.
*/
export class CheckoutSaga {
  constructor(
    private paymentGateway: PaymentGateway,
    private reservationClient: ReservationClient,
    private ticketClient: TicketClient,
    private notificationClient: NotificationClient
  ) {}

  async execute(request: CheckoutRequest): Promise<CheckoutResult> {
    const { reservationId, userId, amount, paymentToken } = request;

    try {
      await this.paymentGateway.charge(amount, paymentToken);

      await this.reservationClient.confirm(reservationId);

      const ticket = await this.ticketClient.issue(reservationId);

      await this.notificationClient.notify(userId, "BOOKING_SUCCESS", { reservationId, ticket });

      return { reservationId, status: "CONFIRMED", ticketId: ticket.ticketId, qrHash: ticket.qrHash };
    } catch (err) {
    
      const reason = err instanceof Error ? err.message : "unknown_error";
      await this.safeCancel(reservationId);
      await this.notificationClient.notify(userId, "BOOKING_FAILED", { reservationId, reason });

      return { reservationId, status: "CANCELLED", failureReason: reason };
    }
  }

  // Cancellation itself must not throw and abort the compensation flow
  private async safeCancel(reservationId: string): Promise<void> {
    try {
      await this.reservationClient.cancel(reservationId);
    } catch (err) {
      // In production this would alert on-call rather than swallow.
      console.error(`CRITICAL: failed to compensate reservation ${reservationId}`, err);
    }
  }
}
