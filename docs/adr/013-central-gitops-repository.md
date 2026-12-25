# ADR 013: Central GitOps Repository

Status: Accepted · 2026-12-25

## Context

The cluster should run other projects alongside the GameHub.

## Decision

All Kubernetes manifests live in one `gitops` repository. Projects are separated by namespaces, quotas, NetworkPolicies and one Argo CD `AppProject` each.

## Alternatives

Manifests in each project repository: no overall view, no clear place for shared infrastructure.

## Consequences

The GameHub CI writes new image digests to `gitops` and needs write access for that. Code and infrastructure changes are separate pull requests.
