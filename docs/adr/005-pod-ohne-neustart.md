# ADR 005: Einzelner Pod ohne Neustart je Partie

Status: Angenommen · 25.12.2026

## Kontext

Der Spielstand liegt nur im Speicher der Instanz.

## Entscheidung

Je Partie ein Pod mit `restartPolicy: Never` und `activeDeadlineSeconds`.

## Alternativen

Deployment oder Job: ein Neustart würde eine leere Partie erzeugen.

## Folgen

Ein Absturz beendet die Partie als `ABORTED`. Wiederherstellung ist nicht Teil des MVP.
