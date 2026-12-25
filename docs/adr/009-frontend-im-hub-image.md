# ADR 009: Frontend und Backend in einem Image

Status: Angenommen · 25.12.2026

## Kontext

Session-Cookie und Origin-Prüfung verlangen dieselbe Origin.

## Entscheidung

Das gebaute Frontend wird vom Spring-Boot-Backend ausgeliefert.

## Alternativen

Eigener Webserver: zweites Deployment ohne Nutzen.

## Folgen

Frontend und Backend haben immer denselben Stand. Lokal leitet Vite API-Aufrufe weiter.
