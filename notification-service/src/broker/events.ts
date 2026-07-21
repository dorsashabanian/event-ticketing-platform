
export type BookingEventType =
  | "reservation.confirmed"
  | "reservation.cancelled"
  | "payment.succeeded"
  | "payment.failed"
  | "ticket.issued"
  | "event.changed";

export interface EventEnvelope<T = any> {
  id: string;
  type: BookingEventType;
  version: 1;
  occurredAt: string;
  correlationId: string;
  causationId?: string;
  producer: string;
  data: T;
}
