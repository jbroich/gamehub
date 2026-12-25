# ADR 002: Hub-Backend hält die Keycloak-Tokens

Status: Angenommen · 25.12.2026

## Kontext

Der Browser darf keine Tokens speichern, die ein XSS-Fehler auslesen könnte.

## Entscheidung

Das Backend führt den OIDC-Login durch. Der Browser erhält nur ein Session-Cookie mit `__Host-`-Präfix.

## Alternativen

Tokens im Browser: per XSS auslesbar, aufwendige Erneuerung.

## Folgen

Sessions liegen in PostgreSQL. CSRF-Schutz ist nötig, das Token liegt in der Server-Session.
