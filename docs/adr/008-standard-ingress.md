# ADR 008: Standard Ingress for Game Instances

Status: Accepted · 2026-12-25

## Context

Every session needs its own subdomain.

## Decision

Kubernetes `Ingress`, with the wildcard certificate held centrally by Traefik.

## Alternatives

Traefik `IngressRoute`: unnecessary coupling to Traefik.

## Consequences

Games have no access to the private key.
