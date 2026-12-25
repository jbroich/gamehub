# ADR 003: Einmalcode für den Eintritt ins Spiel

Status: Angenommen · 25.12.2026

## Kontext

Spieler wechseln ohne neue Anmeldung ins Spiel. Spiele dürfen keinen Zugang zur Plattform erhalten.

## Entscheidung

Der Hub stellt einen 60 Sekunden gültigen Einmalcode aus. Er steht im URL-Fragment, das Spiel-Backend löst ihn beim Hub ein.

## Alternativen

Signiertes JWT: jedes Spiel müsste Signatur, Ablauf und Wiederverwendung selbst korrekt prüfen.

## Folgen

Ein Beitritt braucht einen erreichbaren Hub. Das Spiel führt danach eine eigene Spielersitzung.
