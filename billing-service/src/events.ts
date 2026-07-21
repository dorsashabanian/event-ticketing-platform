import { v4 as uuid } from "uuid";

/**
 * Matches contracts/events/envelope.schema.json exactly (id, type, version,
 * occurredAt, correlationId, producer, data — no additional properties).
 * Kept as a small hand-written helper rather than an ajv-validated import
 * because each service's Docker build only copies its own folder (see
 * root Dockerfile: `COPY ${SERVICE_PATH}/src ./src`) — there's no shared
 * package these services pull `contracts/` from at build time. If that
 * changes (e.g. a private npm package for shared contracts), swap this for
 * real schema validation.
 */
export type BookingEventType =
  | "reservation.confirmed"
  | "reservation.cancelled"
  | "payment.succeeded"
  | "payment.failed"
  | "ticket.issued"
  | "event.changed";

export interface EventEnvelope<T = unknown> {
  id: string;
  type: BookingEventType;
  version: 1;
  occurredAt: string;
  correlationId: string;
  causationId?: string;
  producer: string;
  data: T;
}

export function buildEnvelope<T>(
  type: BookingEventType,
  data: T,
  correlationId: string,
  producer: string,
  causationId?: string
): EventEnvelope<T> {
  return {
    id: uuid(),
    type,
    version: 1,
    occurredAt: new Date().toISOString(),
    correlationId,
    ...(causationId ? { causationId } : {}),
    producer,
    data,
  };
}
