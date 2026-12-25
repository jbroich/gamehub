# Entwicklungsrichtlinien GameHub

Verbindlich für alle Änderungen in diesem Repository. Architektur: `ARCHITECTURE.md`. Reihenfolge und Abnahmekriterien: `PLAN.md`.

## Oberste Regel

Ein neues Spiel darf nie eine Änderung am Hub erfordern. Kein Spielname, keine Spiel-ID und keine Sonderbehandlung für einzelne Spiele in Backend, Frontend, Migrationen oder Kubernetes-Manifesten. Beispielspiele nur in Tests und lokalen Beispieldaten.

## Arbeitsweise

- Ein Arbeitspaket aus `PLAN.md` nach dem anderen. Nichts aus späteren Paketen vorwegnehmen.
- Vor dem Start Abhängigkeiten und Abnahmekriterien lesen. Fehlt eine Angabe des Auftraggebers, nachfragen.
- Nach Abschluss Kriterien und Fortschritt in `PLAN.md` abhaken. Nur abhaken, was tatsächlich geprüft wurde.
- Weicht die Umsetzung von `ARCHITECTURE.md` ab: anhalten, Grund nennen, Freigabe einholen, ADR schreiben, Dokument anpassen.
- Neue Laufzeitabhängigkeiten, neue Infrastruktur und Änderungen am Game Contract brauchen immer eine Freigabe.
- Versionen nachschlagen, nicht aus dem Gedächtnis übernehmen.

## Modulgrenzen

- Module: `user`, `registry`, `lobby`, `session`, `orchestrator`, `statistics`. Technisches Querschnittspaket: `platform`.
- Erlaubte Abhängigkeiten stehen in `ARCHITECTURE.md` 3. Zyklen sind verboten.
- Öffentlich ist nur, was direkt im Modulpaket liegt. Alles andere liegt in Unterpaketen und ist intern.
- Keine Entities, Repositories oder Tabellen fremder Module verwenden. Keine Fremdschlüssel über Schemas hinweg.
- Fabric8- und Docker-Typen kommen nur in ihrem Adapterpaket unter `orchestrator` vor.
- `platform` enthält keine Fachlogik.
- Den Modultest nie abschwächen, um einen Build grün zu bekommen.

## Backend

- Java 21, Spring Boot, Maven. Records für DTOs und Werte, Konstruktorinjektion.
- Controller nehmen Anfragen an und rufen einen Service auf, mehr nicht. Entities erscheinen nie in einer API.
- Zeit über eine injizierte `Clock`, gespeichert in UTC.
- Konfiguration über typisierte `@ConfigurationProperties` mit Validierung. Zeitlimits nie fest im Code.
- Keine Aufrufe an Kubernetes, Docker oder Registries innerhalb einer Datenbanktransaktion.
- Invarianten bei Nebenläufigkeit sichert die Datenbank, nicht eine vorherige Abfrage im Code.
- Start, Stopp, Aufräumen und Ergebnismeldung sind idempotent.
- Fehler als Problem Details (RFC 9457) mit stabilem `code`. Keine Stacktraces oder internen Namen nach außen.
- Keine Schnittstelle mit nur einer Implementierung, außer an Systemgrenzen.

## Datenbank

- Schemaänderungen nur über Flyway. Eine Migration auf `main` wird nie mehr verändert.
- Hibernate prüft das Schema nur (`validate`).
- Das Deployment ersetzt die Anwendung, die Daten bleiben: Migrationen müssen mit vorhandenen Daten funktionieren.

## Frontend

- React, TypeScript im strikten Modus, Vite. Kein `any`.
- API-Typen werden aus OpenAPI generiert und nie von Hand geändert.
- Jede Ansicht behandelt Laden, leer, Fehler und Verbindungsverlust.
- Farben und Abstände nur über Design-Tokens. Dark Theme, zurückhaltende Effekte.
- Bedienbar ab 360 Pixel Breite, per Tastatur, mit Kontrast nach WCAG AA.
- Keine Tokens oder Einmalcodes in `localStorage`, `sessionStorage` oder Logs.

## Game Contract

- `contracts/` ist maßgeblich. Zuerst den Vertrag ändern, dann den Code.
- Innerhalb von v1 nur optionale Ergänzungen. Pflichtfelder, Umbenennungen und geändertes Verhalten erfordern v2.
- Jede Änderung umfasst Schema oder OpenAPI, `GAME_CONTRACT.md`, Mock-Hub und Tests.
- Spiele bekommen nur Daten, die sie für die Partie brauchen. Nie E-Mail, Hub-ID oder Keycloak-ID.

## Sicherheit

- Keine Secrets im Git, auch nicht in Tests, Beispielen oder der Historie. Im Repository nur Sealed Secrets und eindeutig lokale Testwerte.
- Einmalcodes, Instanz-Tokens, Cookies und Keycloak-Tokens nie loggen.
- Jeder Endpunkt hat eine ausdrückliche Zugriffsregel und einen Test für den verweigerten Zugriff. Rolle **und** Besitz des Objekts prüfen.
- CSRF-Token in der Server-Session, nicht im Cookie. Origin-Prüfung für Schreibzugriffe und WebSockets. Kein CORS für Spieladressen. Begründung: `ARCHITECTURE.md` 8.1.
- Spielinstanzen starten im Cluster nur mit freigegebenem Digest, nie mit einem Tag.
- `securityContext`, NetworkPolicies, RBAC und Quotas nie lockern, damit etwas funktioniert. Stattdessen Ursache klären und nachfragen.
- Keine `ClusterRole` für den Hub.

## Tests

- Neues Verhalten kommt mit Tests, eine Fehlerbehebung mit einem Test, der vorher fehlschlägt.
- Unit-Tests für Fachregeln und Zustandsübergänge, Integrationstests mit echtem PostgreSQL über Testcontainers. Kein H2.
- Beide Orchestrator-Adapter bestehen dieselbe Testsuite.
- Nebenläufige Fälle (Start, Beitritt, Einlösen) werden tatsächlich parallel getestet.
- Kein `Thread.sleep`. Zeit über `Clock` steuern, auf Zustände mit Zeitlimit warten.
- Tests nicht löschen, überspringen oder abschwächen, um einen Build grün zu bekommen.

## Infrastruktur

- Argo CD verwaltet die Plattform, der Hub verwaltet Spielinstanzen. Nie vermischen.
- Instanzen tragen Labels unter `gamehub.dev/` und nie `app.kubernetes.io/instance`.
- Kubernetes-Manifeste liegen nur im Repository `gitops`, nie in diesem.
- Der GameHub nutzt nur die Namespaces `gamehub` und `gamehub-games`. Gemeinsame Infrastruktur und andere Projekte nur nach Freigabe ändern.
- Änderungen am Cluster nur über `gitops`. Keine schreibenden `kubectl`-Befehle ohne ausdrückliche Freigabe.

## Git und Dokumentation

- Ein Branch und ein Pull Request je Arbeitspaket. Commits nach Conventional Commits, zum Beispiel `feat(lobby): Host-Wechsel beim Verlassen`.
- ADRs in `docs/adr/NNN-titel.md` mit Kontext, Entscheidung, Alternativen und Folgen. Beschlossene ADRs werden ersetzt, nicht umgeschrieben.
- Bezeichner im Code englisch, Dokumentation deutsch. `GAME_CONTRACT.md` zusätzlich englisch, sobald externe Entwickler dazukommen.
- Kommentare erklären das Warum.

## Fertig heißt

1. Alle Abnahmekriterien sind nachweislich erfüllt.
2. Build, Tests und Modulprüfung sind grün.
3. OpenAPI, generierte Typen und Dokumentation passen zum Code.
4. Der Ablauf wurde lokal einmal wirklich ausgeführt.

## Befehle

| Zweck | Befehl |
|---|---|
| Lokale Umgebung starten | `docker compose up --wait` |
| Lokale Umgebung prüfen | `./scripts/check-local-env.sh` |
| Backend vollständig prüfen und bauen | `cd backend && ./mvnw verify` |
| Backend-Code formatieren | `cd backend && ./mvnw spotless:apply` |
| Backend starten | `cd backend && ./mvnw spring-boot:run` |
| Frontend einrichten | `cd frontend && npm ci` |
| Frontend vollständig prüfen und bauen | `cd frontend && npm run check` |
| Frontend starten | `cd frontend && npm run dev` |

Unter Windows `mvnw.cmd` statt `./mvnw`.
