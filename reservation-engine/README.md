# Reservation Engine (skeleton)

Skeleton implementation of the **Reservation Engine & Inventory** domain from the
Component Diagram — the concurrency-critical core of the ticketing platform.
It demonstrates the seat-locking and saga/compensation mechanisms described in
the Booking Flow sequence diagram and mitigates Risk **R1 (double-booking)** and
**R3 (payment gateway failure)** from the Risk Analysis document.

## What's implemented

| File | Responsibility |
|---|---|
| `src/lock/RedisLockService.ts` | Atomic `SET NX PX` seat locking + Lua-scripted safe release/extend |
| `src/services/ReservationService.ts` | Create / confirm / cancel reservations, TTL sweeper |
| `src/services/PaymentSaga.ts` | Orchestrates charge → confirm → issue ticket, with automatic compensation on failure |
| `src/repositories/InMemoryReservationRepository.ts` | Stand-in for the Postgres `reservations` table (swap the implementation, keep the interface) |
| `src/routes/reservationRoutes.ts` | REST endpoints (`POST /events/:id/reservations`, etc.) |
| `test/reservationService.test.ts` | Proves the concurrency guarantee: 50 simultaneous requests for one seat → exactly 1 winner |

## Why this design

- **Atomicity**: seat locking uses Redis's `SET key val NX PX ttl`, which is a
  single atomic operation — there is no read-then-write window for a race
  condition to slip into.
- **Ownership via fencing tokens**: every lock is tagged with the id of the
  reservation that holds it. Release/extend go through a Lua script that
  checks ownership and deletes atomically, so one reservation can never
  accidentally clear another's lock.
- **Self-healing**: TTL means an abandoned checkout releases the seat
  automatically, without needing a cleanup job to run first. The background
  sweeper in `ReservationService.sweepExpiredReservations` exists only to keep
  the Postgres record's status in sync with reality for reporting purposes.
- **Saga compensation**: `PaymentSaga.checkout` never leaves a seat stuck. Any
  failure after charging (or the charge itself) triggers
  `cancelReservation`, which releases the Redis lock unconditionally.

## Running locally

```bash
npm install
npm test          # runs the concurrency test suite against ioredis-mock
npm run dev        # starts the HTTP API against a real Redis at $REDIS_URL
```

Requires a Redis instance for `npm run dev` (`REDIS_URL`, defaults to
`redis://localhost:6379`). Tests use `ioredis-mock` so no external Redis is
needed to run `npm test`.

## Swapping in production infrastructure

- Replace `InMemoryReservationRepository` with a Postgres-backed repository
  implementing the same three methods (`save`, `findById`, `update`,
  `findExpiredPending`) — see the Deployment Diagram for the target topology.
- Wire `PaymentSaga`'s `PaymentGateway`, `TicketIssuer`, and
  `NotificationDispatcher` interfaces to real HTTP clients for the Billing,
  Ticket, and Notification services (Component Diagram).
- For multi-region Redis, upgrade `RedisLockService` to the Redlock algorithm
  across independent Redis masters instead of a single instance/cluster.

## Not yet implemented (next iterations)

- Postgres repository + migrations
- Virtual waiting room / rate limiting at the API Gateway layer
- Real payment gateway adapter + webhook handling
- Kafka/RabbitMQ event publishing for the Notification Flow
- AuthN/AuthZ middleware (JWT validation)
