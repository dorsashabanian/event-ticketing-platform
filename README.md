# Event Ticketing Platform — Backend Services (skeleton)

Five independently-deployable TypeScript/Express services implementing the
bounded contexts from the Component Diagram. Each has its own
`package.json`, tests, and README-level comments — they share no code or
database, only HTTP contracts, matching the "de-coupled architecture for
independent scaling" goal in the Product Vision document.

| Service | Port (default) | Domain | Key mechanism |
|---|---|---|---|
| `identity-service` | 3000 | Identity & Access Control | JWT auth + RBAC middleware |
| `reservation-engine` | 3001 | Reservation Engine & Inventory | Atomic Redis seat locking (SETNX+TTL) |
| `catalog-service` | 3002 | Event Catalog & Discovery | Search/filter over published events |
| `billing-service` | 3003 | Billing & Checkout | Saga orchestration + compensation |
| `ticket-service` | 3004 | Ticket Issuance | HMAC-signed QR tickets, redemption |
| `notification-service` | 3005 | Notification & Messaging | Retry with backoff + dead-letter queue |
| `waiting-room-service` | 3006 | Virtual Waiting Room | Bounded admission queue with session TTL |
| `api-gateway` | 8080 | API Gateway Layer | JWT verification at the edge + per-user rate limiting + reverse proxy |

All eight services live in this one repository, each in its own top-level
folder with its own `package.json` — a "polyrepo inside a monorepo" layout
so grading/review is a single `git clone` away, while still keeping the
services independently runnable and deployable.

## Repository-wide validation

With Node.js 20+ and Docker installed, install and validate every service from
the repository root:

```bash
npm run install:all
npm run validate
```

Useful focused commands are `npm run build`, `npm run lint`, `npm run test`,
`npm run coverage`, `npm run contract:check`, and `npm run compose:verify`.
The public OpenAPI 3.1 contract is in `contracts/openapi.yaml`; versioned domain
event schemas are in `contracts/events/`. API and event rules are documented in
`docs/API_CONVENTIONS.md`.

## Request flow (maps to the Sequence Diagrams)

```
Buyer → API Gateway → identity-service        (authenticate)
                    → catalog-service          (search/browse)
                    → reservation-engine        (lock seat, Redis SETNX)
                    → billing-service           (POST /checkout)
                        ├─→ MockPaymentGateway   (charge)
                        ├─→ reservation-engine   (confirm | cancel)
                        ├─→ ticket-service       (issue ticket)
                        └─→ notification-service (notify user)
```

If payment fails at any point, `billing-service`'s `CheckoutSaga` always
calls `reservation-engine`'s cancel endpoint, which releases the Redis lock —
this is the concrete implementation of the compensation path in the Booking
Flow sequence diagram (steps 15a-18a) and closes out Risk **R3** from the
Risk Analysis document.

## Running everything with Docker

Docker Compose builds all eight services as production images and starts
Redis with persistent storage:

```bash
cp .env.example .env
# Set strong JWT_SECRET and TICKET_HMAC_SECRET values in .env.
docker compose up --build
```

The React application is available at `http://localhost:5173`, and it proxies
browser API calls to the gateway over the private Compose network. The API
gateway is available directly at `http://localhost:8080`. The individual
services are also published on ports `3000` through `3006` for local
development and debugging. Host ports and runtime settings can be changed in
`.env`; see `.env.example` for the supported values.

Stop the stack with `docker compose down`. To also delete the Redis volume,
run `docker compose down --volumes`.

To build or run one service independently, pass its directory as the build
argument:

```bash
docker build --build-arg SERVICE_PATH=catalog-service -t catalog-service .
docker run --rm -p 3002:3002 catalog-service
```

## Running everything without Docker

Each service is independent; run them in separate terminals:

```bash
# terminal 1
cd identity-service && npm install && npm run dev        # :3000

# terminal 2 (needs a local Redis: docker run -p 6379:6379 redis)
cd reservation-engine && npm install && npm run dev       # :3001

# terminal 3
cd catalog-service && npm install && npm run dev          # :3002

# terminal 4
cd billing-service && npm install && npm run dev          # :3003

# terminal 5
cd ticket-service && npm install && npm run dev           # :3004

# terminal 6
cd notification-service && npm install && npm run dev     # :3005

# terminal 7
cd waiting-room-service && npm install && npm run dev     # :3006

# terminal 8
cd api-gateway && npm install && npm run dev               # :8080  (entry point for everything above)
```

Each service can also be tested in complete isolation — no other service or
external dependency needs to be running:

```bash
cd <any-service> && npm install && npm test
```

## What's deliberately left out of this skeleton

- **Real Postgres persistence** — every service currently uses an in-memory
  store so the skeleton runs with zero external infra beyond Redis. Swap the
  repository classes for real DB clients per service (see each service's
  inline comments for the exact interface to implement).
- **Kafka/RabbitMQ broker** — `billing-service` calls `notification-service`
  over plain HTTP for simplicity; production should publish to a topic per
  the Notification Flow sequence diagram instead.
- **Kubernetes manifests / Terraform** — these remain natural next
  deliverables for production deployment.
- **Service-to-service auth propagation** — `api-gateway` verifies the JWT
  once at the edge and injects `x-user-id`/`x-user-role` headers, but the
  downstream services don't yet re-verify those headers came from a trusted
  gateway (add mTLS or a shared-secret header check before production).

## Test coverage summary

All 8 services pass their own test suite (48 tests total), each targeting the
specific risk it's responsible for mitigating:

- `identity-service` (5 tests) — registration/login, RBAC enforcement
- `reservation-engine` (5 tests) — concurrency safety (50 simultaneous
  requests for 1 seat → exactly 1 winner), rollback, TTL sweeper
- `catalog-service` (5 tests) — search/filter correctness
- `billing-service` (6 tests) — saga happy path + 3 distinct compensation
  scenarios (decline, timeout, downstream failure after payment succeeds)
- `ticket-service` (5 tests) — issuance idempotency, tamper detection, single-use redemption
- `notification-service` (5 tests) — retry/backoff, dead-letter queue
- `waiting-room-service` (7 tests) — bounded admission under 50 concurrent joins, TTL expiry, per-event isolation
- `api-gateway` (10 tests) — auth guard, rate limiting (429), real HTTP proxying to a downstream service
