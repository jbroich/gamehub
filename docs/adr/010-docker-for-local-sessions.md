# ADR 010: Docker Orchestration for Local Development

Status: Accepted · 2026-12-25

## Context

Developers should be able to run the entire flow without Kubernetes.

## Decision

A second adapter starts games through the Docker Engine API, routed by Traefik.

## Alternatives

Local Kubernetes: harder to get started.

## Consequences

Both adapters must pass the same test suite.
