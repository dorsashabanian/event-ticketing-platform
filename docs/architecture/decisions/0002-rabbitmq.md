# ADR 0002: RabbitMQ for asynchronous domain events

- Status: Accepted
- Date: 2026-07-21

## Context

Synchronous billing-to-notification calls couple availability and cannot safely buffer traffic bursts. The course project needs demonstrable acknowledgements, retries, and dead-letter handling.

## Decision

Use RabbitMQ with durable topic exchanges, durable queues, publisher confirms, manual consumer acknowledgements, retry queues, and dead-letter queues. Publish only after durable state changes through a transactional outbox.

## Consequences

Consumers must be idempotent and track processed event IDs. Event schemas are versioned under `contracts/events`. RabbitMQ adds local and production operational responsibility.
