import { EventEnvelope } from "./events";

export interface MappedNotification {
  userId: string;
  event: "BOOKING_SUCCESS" | "BOOKING_FAILED";
  payload: unknown;
}

/**
 * Not every event type on the exchange is meant for this service — a
 * consumer only binds to the routing keys it cares about, but this mapping 
 * stays defensive in case the binding list ever widens.
 */
export function mapEnvelopeToNotification(envelope: EventEnvelope): MappedNotification | null {
  const data = envelope.data as Record<string, unknown>;
  const userId = (data.userId as string) ?? "unknown";

  if (envelope.type === "payment.succeeded") {
    return { userId, event: "BOOKING_SUCCESS", payload: data };
  }
  if (envelope.type === "payment.failed") {
    return { userId, event: "BOOKING_FAILED", payload: data };
  }
  return null;
}
