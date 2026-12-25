# ADR 010: Docker-Orchestrierung für die lokale Entwicklung

Status: Angenommen · 25.12.2026

## Kontext

Entwickler sollen den gesamten Ablauf ohne Kubernetes ausführen können.

## Entscheidung

Ein zweiter Adapter startet Spiele über die Docker Engine API, geroutet durch Traefik.

## Alternativen

Lokales Kubernetes: höhere Einstiegshürde.

## Folgen

Beide Adapter müssen dieselbe Testsuite bestehen.
