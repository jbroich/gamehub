# ADR 001: Modular Monolith with Verified Module Boundaries

Status: Accepted · 2026-12-25

## Context

The hub covers several business areas but is run by a small team on a single VPS.

## Decision

One Spring Boot deployment. Spring Modulith verifies the module boundaries on every build.

## Alternatives

Microservices: more operational overhead and distributed transactions with no benefit at this size.

## Consequences

Modules can be extracted later. All modules are deployed together.
