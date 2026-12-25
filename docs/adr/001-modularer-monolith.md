# ADR 001: Modularer Monolith mit geprüften Modulgrenzen

Status: Angenommen · 25.12.2026

## Kontext

Der Hub hat mehrere Fachbereiche, wird aber von einem kleinen Team auf einem einzelnen VPS betrieben.

## Entscheidung

Ein Spring-Boot-Deployment. Spring Modulith prüft die Modulgrenzen bei jedem Build.

## Alternativen

Microservices: mehr Betriebsaufwand und verteilte Transaktionen ohne Nutzen bei dieser Größe.

## Folgen

Module lassen sich später herauslösen. Alle Module werden gemeinsam ausgerollt.
