# ADR 014: Gemeinsames Keycloak, getrennte Datenbanken

Status: Angenommen · 25.12.2026

## Kontext

Auf einem VPS ist RAM knapp. Projekte sollen sich trotzdem nicht gegenseitig stören.

## Entscheidung

Ein Keycloak im Namespace `keycloak` mit einem Realm je Projekt. PostgreSQL betreibt jedes Projekt selbst.

## Alternativen

Keycloak je Projekt: zu viel RAM. Gemeinsames PostgreSQL: Updates und Wiederherstellungen betreffen alle Projekte.

## Folgen

Updates oder Ausfälle von Keycloak betreffen die Anmeldung aller Projekte. Benutzerkonten gelten je Realm, eine gemeinsame Anmeldung über Projekte hinweg gibt es zunächst nicht.
