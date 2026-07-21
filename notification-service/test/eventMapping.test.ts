import { mapEnvelopeToNotification } from "../src/broker/eventMapping";
import { EventEnvelope } from "../src/broker/events";

function envelope(type: EventEnvelope["type"], data: unknown): EventEnvelope {
  return {
    id: "evt-1",
    type,
    version: 1,
    occurredAt: new Date().toISOString(),
    correlationId: "res-1",
    producer: "billing-service",
    data,
  };
}

describe("mapEnvelopeToNotification", () => {
  it("maps payment.succeeded to BOOKING_SUCCESS", () => {
    const result = mapEnvelopeToNotification(envelope("payment.succeeded", { userId: "user-1", reservationId: "res-1" }));
    expect(result).toEqual({
      userId: "user-1",
      event: "BOOKING_SUCCESS",
      payload: { userId: "user-1", reservationId: "res-1" },
    });
  });

  it("maps payment.failed to BOOKING_FAILED", () => {
    const result = mapEnvelopeToNotification(envelope("payment.failed", { userId: "user-2", reason: "declined" }));
    expect(result?.event).toBe("BOOKING_FAILED");
  });

  it("returns null for event types this service doesn't handle", () => {
    const result = mapEnvelopeToNotification(envelope("event.changed", { eventId: "e1", changeType: "PUBLISHED" }));
    expect(result).toBeNull();
  });

  it("falls back to 'unknown' userId if the payload is missing it", () => {
    const result = mapEnvelopeToNotification(envelope("payment.succeeded", { reservationId: "res-1" }));
    expect(result?.userId).toBe("unknown");
  });
});
