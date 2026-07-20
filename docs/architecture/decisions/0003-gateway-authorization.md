# ADR 0003: Gateway authentication with service authorization

- Status: Accepted
- Date: 2026-07-21

## Context

The gateway currently verifies JWTs and injects identity headers, but downstream services cannot prove that those headers came from a trusted gateway. Authentication at the edge alone does not enforce resource ownership.

## Decision

The gateway authenticates public requests and forwards identity plus a correlation ID. Each owning service authorizes roles and resource ownership. Internal calls use a separate service credential locally and workload identity/mTLS in production.

## Consequences

Authorization logic remains close to domain data. Direct access to internal service ports must be removed in production. Services must reject untrusted identity headers.
