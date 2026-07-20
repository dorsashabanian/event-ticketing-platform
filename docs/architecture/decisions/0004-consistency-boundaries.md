# ADR 0004: Strong consistency inside a service, events across services

- Status: Accepted
- Date: 2026-07-21

## Context

A global distributed transaction would tightly couple reservation, payment, ticketing, and notification services. Failure recovery still requires explicit business actions.

## Decision

Use ACID transactions within a service boundary. Coordinate checkout across services as an idempotent persisted saga. Publish state changes using transactional outboxes; consume them idempotently. Use compensation for business rollback and reconciliation for uncertain outcomes.

## Consequences

Clients observe explicit intermediate states. Operations require correlation IDs, saga visibility, retry policies, and reconciliation jobs. Exactly-once delivery is not assumed.
