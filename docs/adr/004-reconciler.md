# ADR 004: Sollzustand in PostgreSQL mit Reconciler

Status: Angenommen · 25.12.2026

## Kontext

Der Hub kann zwischen Datenbank-Commit und Kubernetes-Aufruf abstürzen.

## Entscheidung

Der gewünschte Zustand steht in PostgreSQL. Ein Reconciler gleicht die Instanzen regelmäßig und idempotent an.

## Alternativen

Direkter Aufruf im Request: verwaiste oder fehlende Instanzen nach einem Absturz.

## Folgen

Der Start ist asynchron. Ressourcennamen folgen aus der Session-ID.
