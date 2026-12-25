# ADR 007: Eine Hub-Replik im MVP

Status: Angenommen · 25.12.2026

## Kontext

Mehrere Repliken müssten WebSocket-Nachrichten untereinander austauschen. Das Ziel ist ein einzelner VPS.

## Entscheidung

Eine Replik mit Deployment-Strategie `Recreate`.

## Alternativen

Mehrere Repliken mit Message Broker: zusätzliche Infrastruktur ohne Ausfallschutz auf einem Server.

## Folgen

Kurze Unterbrechung beim Ausrollen. Laufende Partien sind nicht betroffen.
