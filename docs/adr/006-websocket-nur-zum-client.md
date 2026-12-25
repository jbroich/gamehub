# ADR 006: Lobby-WebSocket nur vom Server zum Client

Status: Angenommen · 25.12.2026

## Kontext

Die Lobby braucht Echtzeitanzeige und zuverlässige Befehle.

## Entscheidung

Befehle laufen über REST. Der WebSocket sendet nach jeder Änderung den vollständigen Lobbyzustand.

## Alternativen

Befehle über WebSocket: zweite Fehlerbehandlung und Autorisierung.

## Folgen

Nach einem Verbindungsabbruch genügt neu verbinden. Etwas mehr Datenvolumen.
