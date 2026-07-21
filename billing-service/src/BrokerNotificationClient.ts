import { NotificationClient } from "./clients";
import { MessageBroker } from "./broker/MessageBroker";
import { buildEnvelope } from "./events";

/*
 * Replaces the direct HTTP call to notification-service with a published
 * domain event, closing the gap flagged in ADR 0002: billing and
 * notification no longer need to know about each other's network address
 * or even be online at the same moment — RabbitMQ buffers the event durably
 * until notification-service's consumer is ready to process it. This is
 * also what makes traffic-burst buffering possible (Risk R2/R5): a spike of
 * bookings doesn't turn into a spike of synchronous HTTP calls that could
 * take notification-service down with it.
 *
 * Implements the same `NotificationClient` interface `CheckoutSaga` already
 * depended on, so the saga's logic and its existing unit tests are
 * completely unaffected by this change — only the wiring in index.ts differs.
 */
export class BrokerNotificationClient implements NotificationClient {
  constructor(private broker: MessageBroker, private producer = "billing-service") {}

  async notify(userId: string, event: "BOOKING_SUCCESS" | "BOOKING_FAILED", payload: unknown): Promise<void> {
    const p = (payload ?? {}) as Record<string, unknown>;
    const reservationId = (p.reservationId as string) ?? "unknown";

    const envelope = buildEnvelope(
      event === "BOOKING_SUCCESS" ? "payment.succeeded" : "payment.failed",
      {
        paymentId: (p.ticket as any)?.ticketId ?? reservationId,
        reservationId,
        userId,
        ...(event === "BOOKING_FAILED" ? { reason: p.reason ?? "unknown_error" } : {}),
        ...(event === "BOOKING_SUCCESS" ? { ticket: p.ticket } : {}),
      },
      reservationId, // correlationId: ties every event for one checkout together
      this.producer
    );

    // Publish failures are logged, not thrown — a lost notification should
    // never unwind an already-confirmed booking (see CheckoutSaga: this call
    // happens after the payment/ticket outcome is already final).
    await this.broker.publish(envelope).catch((err) => {
      console.error("failed to publish domain event (non-fatal)", err);
    });
  }
}
