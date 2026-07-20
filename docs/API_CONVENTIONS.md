# API and Event Conventions

These conventions apply to new endpoints immediately. Legacy fields called out in `contracts/openapi.yaml` are migrated when their owning service receives durable persistence.

## HTTP

- Public APIs are exposed only through the gateway and described by OpenAPI 3.1.
- Resource IDs and idempotency keys are UUIDs.
- New timestamp fields are ISO 8601 UTC strings. Do not introduce additional epoch timestamp fields.
- Monetary values use integer minor units and a three-letter ISO 4217 currency code.
- List endpoints use one documented pagination shape consistently. The current catalog compatibility API returns `results` and `total` with `page/pageSize` inputs.
- Clients send `x-correlation-id` when continuing an existing workflow. The gateway creates one otherwise, returns it in the response, and forwards it downstream.
- Retryable mutations require `Idempotency-Key`. A repeated key with the same normalized request returns the original result; a different request returns `409`.

## Errors

New and migrated endpoints return:

```json
{
  "error": {
    "code": "seat_unavailable",
    "message": "One or more selected seats are no longer available.",
    "correlationId": "2f452f46-4533-4d4c-a62d-ff8a7f84286e",
    "fieldErrors": {
      "seatIds": ["Contains an unavailable seat."]
    }
  }
}
```

`code` is stable and machine-readable. `message` is safe for users but not used for program logic. `fieldErrors` is optional. Internal stack traces and secrets are never returned.

## Authentication and authorization

- Use `Authorization: Bearer <access-token>` on protected public endpoints.
- The gateway authenticates; the owning service authorizes roles and resource ownership.
- Public registration always creates a BUYER. Privileged roles require an authenticated admin operation.
- Service credentials and user credentials are separate.

## Domain events

- Events use the envelope in `contracts/events/envelope.schema.json`.
- Event names are past-tense facts in lower-case dotted form.
- Published events are immutable. Breaking payload changes require a new envelope version or event type.
- Publishers use an outbox and publisher confirms. Consumers acknowledge only after durable handling and are idempotent by event ID.
- `correlationId` connects all work in one user/business workflow; `causationId` points to the triggering event when applicable.
