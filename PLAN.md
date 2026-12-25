# GameHub: Implementierungsplan

Status: **Freigegeben am 25.12.2026** · Architektur: [ARCHITECTURE.md](ARCHITECTURE.md) · Regeln: [CLAUDE.md](CLAUDE.md)

## Vorgehen

- **Risiken zuerst:** Zertifikate, Netzwerkregeln und Game Contract werden geklärt, bevor darauf aufgebaut wird.
- **Vertrag vor Hub:** Das Quiz entsteht gegen einen simulierten Hub. So zeigt sich früh, ob der Vertrag eigenständig nutzbar ist.
- **Erst lokal, dann Cluster:** Der vollständige Ablauf läuft zuerst mit Docker.
- Jedes Arbeitspaket ist ein Pull Request, hat prüfbare Abnahmekriterien und lässt `main` lauffähig.

Umfang: **S** klein, **M** mittel, **L** groß. L-Pakete dürfen bei Bedarf geteilt werden.

## Meilensteine

| Meilenstein | Nach Phase | Sichtbares Ergebnis |
|---|---|---|
| M1 | 1 | Quiz ist gegen den simulierten Hub spielbar |
| M2 | 4 | Kompletter Ablauf läuft lokal, von der Anmeldung bis zum Ergebnis |
| M3 | 5 | Partien laufen isoliert im Cluster und werden aufgeräumt |
| M4 | 6 | MVP ist abgenommen, ein zweites Spiel lief ohne Hub-Änderung |

## Phase 0: Fundament

### 0.1 Projektgerüst (M)
Backend, Frontend, CI und ADRs 001 bis 012.
- [x] Ein Befehl baut und testet das Backend, einer das Frontend
- [x] Der Modultest schlägt bei einem verbotenen Zugriff nachweislich fehl
- [x] Fabric8 und Spring Boot laufen gemeinsam, ein JSON-Test belegt es
- [x] GitHub Actions prüft jeden Pull Request

### 0.2 Lokale Umgebung (S), nach 0.1
Docker Compose mit PostgreSQL, Keycloak samt importiertem Realm und Traefik.
- [ ] `docker compose up` genügt auf einem frischen Rechner, auch unter Windows mit Docker Desktop
- [x] Testbenutzer für Spieler, Entwickler und Admin sind vorhanden und nur lokal gültig

### 0.3 Cluster-Machbarkeit (M), unabhängig
Wegwerf-Prototyp für die größten Infrastrukturrisiken. **Braucht:** Domain, DNS-Anbieter, Daten des VPS.
- [ ] Ein Test-Pod ist unter `https://test.play.<domain>` mit gültigem Wildcard-Zertifikat erreichbar
- [ ] Der Pod läuft unter dem Profil `restricted`
- [ ] Er erreicht Port 8081 eines Test-Hubs, aber weder Internet noch PostgreSQL noch Kubernetes API
- [ ] Gemessen ist, wie lange nach dem Pod-Start die Sperre greift
- [ ] Ein Pod im Cluster erreicht die öffentlichen Adressen von Keycloak und Spielen
- [ ] Tatsächlicher Speicherbedarf ist gemessen, die Quota für Spiele daraus festgelegt
- [ ] Von außen sind nur die Ports 80 und 443 sowie abgesichertes SSH erreichbar
- [ ] Ergebnisse stehen in einem ADR, Abweichungen in ARCHITECTURE.md

### 0.4 Zentrales GitOps-Repository (M), nach 0.3
Repository `gitops` mit Einstiegspunkt, `AppProject`-Regeln, cert-manager und Sealed Secrets. **Braucht:** Bestandsaufnahme von Argo CD.
- [ ] Vorhandene Argo-CD-Anwendungen laufen unverändert weiter
- [ ] cert-manager, Wildcard-Zertifikat und Sealed Secrets kommen aus dem Repository
- [ ] Ein Testprojekt wird nur durch einen neuen Ordner und einen Projekteintrag ausgerollt
- [ ] Argo CD lehnt es ab, wenn ein Projekt in einen fremden Namespace ausrollen will
- [ ] Der Weg für neue Projekte ist im README beschrieben

## Phase 1: Game Contract und Quiz

### 1.1 Vertrag v1 (M), nach 0.1
Manifest-Schema, OpenAPI-Datei und Anleitung für Entwickler.
- [ ] CI prüft Schema, OpenAPI und alle Beispiele
- [ ] Die Anleitung nennt jede Pflicht samt Beispiel ohne SDK, nur mit HTTP

### 1.2 Mock-Hub (M), nach 1.1
Container, der die Game API simuliert und Einmalcodes für Testspieler ausstellt.
- [ ] Ein Spiel lässt sich ohne GameHub entwickeln
- [ ] Prüfmodus meldet Verstöße bei Health Check, Einlösen, Heartbeat, Ergebnis und Nicht-Root-Betrieb
- [ ] Ausfälle des Hubs lassen sich simulieren

### 1.3 Quiz Battle (L), nach 1.2
Eigenes Repository, TypeScript, selbst geschriebene Fragen.
- [ ] Zwei bis acht Spieler beantworten gleichzeitig Fragen und sehen eine Rangliste
- [ ] Neuladen führt zurück in die Partie
- [ ] Eine Partie mit zu wenigen Spielern wird als `ABORTED` gemeldet
- [ ] Der Prüfmodus des Mock-Hubs läuft in der CI des Quiz und ist grün
- [ ] Image ist öffentlich auf GHCR, für amd64 und arm64

## Phase 2: Anmeldung und Katalog

### 2.1 Anmeldung (M), nach 0.2
Login über Keycloak, Session in PostgreSQL, Profil, CSRF-Schutz.
- [ ] Registrieren, Anmelden und Abmelden funktionieren
- [ ] Im Browser ist kein Keycloak-Token zu finden
- [ ] Tests weisen Anfragen mit fremder Origin oder ohne CSRF-Token ab
- [ ] Ein Neustart des Hubs meldet niemanden ab

### 2.2 Game Registry (L), nach 1.1 und 2.1
Spiele anlegen, Manifest einreichen, Digest auflösen, freigeben, deaktivieren.
- [ ] Ungültige Manifeste liefern alle Fehler auf einmal
- [ ] Ein nach der Einreichung verschobenes Tag ändert den gespeicherten Digest nicht
- [ ] Nicht erlaubte Registries und unpassende Prozessorarchitekturen werden abgelehnt
- [ ] Entwickler können fremde Spiele nicht ändern

### 2.3 Frontend-Grundlage und Katalog (M), nach 2.2
Dark Theme, Navigation, Spieleübersicht, Detailseite, einfache Seiten für Einreichung und Freigabe.
- [ ] Bedienbar ab 360 Pixel Breite und vollständig per Tastatur
- [ ] Lade-, Leer- und Fehlerzustände sind gestaltet
- [ ] Ein freigegebenes Spiel erscheint ohne Neustart des Hubs

## Phase 3: Lobby

### 3.1 Lobby-Logik (M), nach 2.2
Erstellen, Beitreten per Code, Ready-Status, Host-Rechte, Verlassen.
- [ ] Der letzte freie Platz wird bei gleichzeitigen Beitritten nur einmal vergeben
- [ ] Host-Wechsel und Schließen sind getestet
- [ ] Beitrittsversuche sind begrenzt

### 3.2 Echtzeit und Lobby-Ansicht (M), nach 2.3 und 3.1
- [ ] Änderungen erscheinen bei allen Mitgliedern innerhalb einer Sekunde
- [ ] Nach einem Verbindungsabbruch stimmt der Zustand wieder
- [ ] Nichtmitglieder und fremde Origins erhalten keine Verbindung
- [ ] Einladung per Code und Link, der Link übersteht eine nötige Anmeldung

## Phase 4: Partie lokal

### 4.1 Sitzung und Game API (L), nach 1.1 und 3.1
Zustandsautomat, Einmalcodes, Instanz-Token, Heartbeat, Ergebnis, eigener Port.
- [ ] Zwei gleichzeitige Startanfragen ergeben genau eine Partie
- [ ] Ein Einmalcode gelingt genau einmal, nur rechtzeitig und nur in der richtigen Partie
- [ ] Ein Instanz-Token hat keinen Zugriff auf andere Partien oder die Hub-API
- [ ] Die Game API ist auf dem öffentlichen Port nicht erreichbar
- [ ] Die Implementierung entspricht nachweislich der OpenAPI-Datei

### 4.2 Reconciler (M), nach 4.1
Getestet gegen einen simulierten Orchestrator.
- [ ] Jede Zeile der Tabelle in ARCHITECTURE.md 5.2 hat einen Test
- [ ] Ein Absturz nach jedem einzelnen Schritt hinterlässt keine verwaiste Instanz
- [ ] Ein Hub-Neustart bricht keine laufende Partie ab

### 4.3 Docker-Adapter (M), nach 0.2 und 4.2
- [ ] Die gemeinsame Orchestrator-Testsuite ist grün
- [ ] Spieladressen funktionieren in Chrome, Firefox und Edge

### 4.4 Start und Rückweg im Frontend (S), nach 3.2, 4.3 und 1.3
- [ ] Automatischer Browsertest: zwei Spieler melden sich an, spielen das Quiz und sehen das Ergebnis in der Lobby
- [ ] Jeder Fehlergrund führt zu einer verständlichen Meldung
- [ ] Wer das Spiel verlässt, kommt über die Lobby zurück in die laufende Partie

## Phase 5: Kubernetes

### 5.1 Kubernetes-Adapter (L), nach 0.3 und 4.2
- [ ] Die gemeinsame Orchestrator-Testsuite ist gegen echtes K3s grün
- [ ] Nach einem Stopp sind Secret, Pod, Service und Ingress entfernt
- [ ] Erschöpfte Quota ergibt `CAPACITY_EXHAUSTED`, fehlendes Image `IMAGE_UNAVAILABLE`
- [ ] `RUNNING` wird erst gesetzt, wenn die Instanz über Traefik antwortet

### 5.2 Spiele-Namespace (M), nach 0.4
Im Repository `gitops`: RBAC, Quota, LimitRange, NetworkPolicies, Pod Security.
- [ ] Automatische Tests belegen jede Sperre aus ARCHITECTURE.md 8.3
- [ ] Der Hub kann außerhalb von `gamehub-games` nichts anlegen oder lesen

## Phase 6: Auslieferung und MVP-Abnahme

### 6.1 Keycloak und Datenbanken (L), nach 0.4
Im Repository `gitops`: gemeinsames Keycloak mit Realm `gamehub`, PostgreSQL je Projekt, Sicherungen. **Braucht:** SMTP-Zugang, Sicherungsziel.
- [ ] Die Plattform lässt sich aus `gitops` neu aufbauen
- [ ] Ein zweiter Realm lässt sich anlegen, ohne den GameHub zu beeinflussen
- [ ] Kein Secret liegt unverschlüsselt im Git
- [ ] Datenbank und Sealed-Secrets-Schlüssel sind außerhalb des VPS gesichert, die Wiederherstellung wurde geprobt
- [ ] Unter Speicherdruck werden Spiele vor der Plattform beendet

### 6.2 Hub-Auslieferung (M), nach 5.1, 5.2 und 6.1
- [ ] Ein Merge auf `main` trägt den neuen Digest in `gitops` ein und wird ohne Handarbeit ausgerollt
- [ ] Der Schlüssel der CI kann nur in `gitops` schreiben und ist nur auf `main` nutzbar
- [ ] Eine laufende Partie übersteht das Deployment
- [ ] Argo CD löscht keine Spielinstanzen

### 6.3 Zweites Spiel (S), nach 6.2
Ein sehr kleines Spiel in einer dritten Sprache, eigenes Repository.
- [ ] Entstanden nur mit Anleitung und Mock-Hub
- [ ] Registriert, freigegeben und gespielt ohne Commit oder Deployment im Hub
- [ ] Erkenntnisse sind eingearbeitet, danach ist Vertrag v1 eingefroren

### 6.4 MVP-Abnahme (M), nach 6.3
- [ ] Alle elf Schritte unten laufen im Cluster
- [ ] Fehlerfälle geprüft: Pod gelöscht, Hub neu gestartet, Heartbeat bleibt aus, Quota erschöpft
- [ ] Nach zehn Partien gibt es keine verwaisten Ressourcen

## Abdeckung der MVP-Schritte

| Schritt aus dem Briefing | Arbeitspakete |
|---|---|
| 1. Registrieren und anmelden | 2.1, 6.1 |
| 2. Spiel aus dem Katalog wählen | 2.2, 2.3 |
| 3. Lobby erstellen | 3.1, 3.2 |
| 4. Beitritt per Einladungscode | 3.1, 3.2 |
| 5. Host startet | 4.1, 4.4 |
| 6. Kubernetes stellt Instanz bereit | 4.2, 5.1, 5.2 |
| 7. Authentifiziert verbinden | 4.1, 4.4 |
| 8. Gemeinsam spielen | 1.3 |
| 9. Ergebnis übermitteln | 4.1 |
| 10. Instanz entfernen | 4.2, 5.1 |
| 11. Weiteres Spiel ohne Hub-Änderung | 2.2, 6.3 |

## Nach dem MVP

In vorgeschlagener Reihenfolge, Zuschnitt nach der Abnahme:

1. Developer Portal: Übersicht eigener Partien und Einsicht in Logs
2. Öffentliche Lobbys
3. Freundesliste und direkte Einladungen
4. Statistiken und Ranglisten
5. Starter-Repository, danach optionales Java-SDK
6. Achievements, erfordern eine Erweiterung des Vertrags
7. Image-Kopie in die eigene Registry und Vorabladen auf die Nodes
8. Mehrere Hub-Repliken

## Fortschritt

| Phase | Status |
|---|---|
| Planung | Abgeschlossen |
| 0 | In Arbeit: 0.1 fertig, 0.2 fertig bis auf den Test unter Windows |
| 1 bis 6 | Offen |
