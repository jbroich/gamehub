# ADR 011: Sealed Secrets im Git

Status: Angenommen · 25.12.2026

## Kontext

Argo CD baut die Plattform aus dem Repository auf, Klartext-Secrets sind dort verboten.

## Entscheidung

Secrets werden mit Sealed Secrets verschlüsselt eingecheckt.

## Alternativen

Von Hand angelegte Secrets: nicht reproduzierbar. Externer Secret-Dienst: zusätzliche Infrastruktur.

## Folgen

Der Schlüssel des Controllers muss außerhalb des VPS gesichert werden.
