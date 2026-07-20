# ADR 0001: Database ownership per bounded context

- Status: Accepted
- Date: 2026-07-21

## Context

Independent scaling and schema evolution are undermined if services read and write one another's tables. The prototype currently uses process-local maps and needs durable storage.

## Decision

Use PostgreSQL as the durable store, with a distinct database/schema owner and credentials for each bounded context. A service may access another context only through a versioned API or domain event. Redis is not a durable domain database.

## Consequences

Cross-domain joins move to API composition or event-driven projections. Some data is intentionally eventually consistent. Migrations are owned and deployed by the corresponding service.
