# GameHub: Zielarchitektur

Status: **Freigegeben am 25.12.2026** · Stand: 25.12.2026 · Umsetzung: siehe [PLAN.md](PLAN.md)

Wichtigstes Ziel: Unabhängige Entwickler veröffentlichen neue Spiele, ohne dass der Hub geändert oder neu ausgerollt wird. Jede Entscheidung unten wird daran gemessen.

## 1. Entscheidungen

Diese Punkte hat der Auftraggeber entschieden:

| Thema | Entscheidung | Folge |
|---|---|---|
| Spieladressen | Subdomains der Hub-Domain | Hub und Spiele sind für den Browser dieselbe *Site*. Zusätzlicher Schutz: Abschnitt 8.1 |
| Weg ins Spiel | Weiterleitung auf die Spielseite | Kein iframe, Rückweg über eine Rücksprungadresse |
| Images im MVP | Nur öffentliche Images | Keine Pull-Secrets, keine fremden Zugangsdaten |
| Vorhanden im Cluster | Nur Argo CD | Keycloak, PostgreSQL und cert-manager werden neu eingerichtet |
| GitOps | Ein zentrales Repository `gitops` für den ganzen Cluster, Trennung der Projekte über Namespaces | Dieses Repository enthält keine Kubernetes-Manifeste: Abschnitt 4.1 |
| Betriebsumgebung | VPS, angenommen wird ein einzelner Server | Kein Ausfallschutz, knappe Ressourcen: Abschnitt 12.1 |

Die folgenden Punkte sind freigegeben. Begründungen stehen in den [ADRs](docs/adr/).

| ADR | Entscheidung | Wichtigste Alternative und Grund dagegen |
|---|---|---|
| 001 | Modularer Monolith, Modulgrenzen per Spring Modulith geprüft | Microservices: Betriebsaufwand ohne Nutzen bei dieser Größe |
| 002 | Hub-Backend hält die Keycloak-Tokens, Browser bekommt nur ein Session-Cookie | Tokens im Browser: per XSS auslesbar |
| 003 | Eintritt ins Spiel über Einmalcode, den das Spiel-Backend einlöst | Signiertes JWT: jedes Spiel müsste Signatur, Ablauf und Wiederverwendung selbst korrekt prüfen |
| 004 | Sollzustand in PostgreSQL, Reconciler gleicht Kubernetes an | Direkter Aufruf im Request: verwaiste Instanzen nach einem Absturz |
| 005 | Pod statt Deployment oder Job, `restartPolicy: Never` | Neustart: Spielstand liegt im Speicher und wäre ohnehin verloren |
| 006 | Lobby-WebSocket nur vom Server zum Client, Befehle über REST | Beide Richtungen über WebSocket: zweite Fehlerbehandlung und Autorisierung |
| 007 | Hub im MVP mit einer Replik, Strategie `Recreate` | Mehrere Repliken: brauchen einen Message Broker für WebSockets |
| 008 | Standard-`Ingress` statt Traefik-`IngressRoute` für Spiele | CRD: unnötige Bindung an Traefik |
| 009 | Frontend wird mit dem Backend in einem Image ausgeliefert | Eigener Webserver: zweites Deployment ohne Nutzen, gleiche Origin ist ohnehin nötig |
| 010 | Lokale Orchestrierung über Docker, geroutet durch Traefik | Kubernetes lokal: höhere Einstiegshürde |
| 011 | Sealed Secrets für verschlüsselte Secrets im Git | Klartext-Secrets von Hand: nicht reproduzierbar |
| 012 | Referenzspiel in TypeScript | Java: würde die Sprachunabhängigkeit des Vertrags nicht beweisen |
| 013 | Zentrales GitOps-Repository für alle Projekte des Clusters | Manifeste je Projekt-Repository: kein Gesamtüberblick, gemeinsame Infrastruktur ohne klaren Ort |
| 014 | Gemeinsames Keycloak mit einem Realm je Projekt, PostgreSQL je Projekt | Keycloak je Projekt: zu viel RAM. Gemeinsames PostgreSQL: Updates und Wiederherstellungen betreffen alle |

## 2. Überblick

```mermaid
flowchart LR
    B[Browser]
    subgraph Cluster[K3s-Cluster]
        T[Traefik]
        subgraph NS1[Namespace gamehub]
            H[GameHub]
            P[(PostgreSQL)]
        end
        subgraph NS3[Namespace keycloak]
            K[Keycloak]
            KP[(PostgreSQL)]
        end
        subgraph NS2[Namespace gamehub-games]
            G1[Spielinstanz A]
            G2[Spielinstanz B]
        end
        API[Kubernetes API]
    end
    B -->|hub.example.com| T
    B -->|auth.example.com| T
    B -->|gs-ID.play.example.com| T
    T --> H
    T --> K
    T --> G1
    T --> G2
    H --> P
    K --> KP
    H --> K
    H -->|Pods, Services, Ingress| API
    G1 -->|Game API, Port 8081| H
    G2 -->|Game API, Port 8081| H
```

| Adresse | Zweck |
|---|---|
| `hub.example.com` | Frontend, REST-API und WebSocket |
| `auth.example.com` | Keycloak, gemeinsam für alle Projekte, Realm `gamehub` |
| `gs-<sessionId>.play.example.com` | Je Partie eine Spielinstanz |

`example.com` ist Platzhalter, alle Adressen sind konfigurierbar. Für `*.play.example.com` braucht es einen Wildcard-DNS-Eintrag und ein Wildcard-Zertifikat. cert-manager stellt es per DNS-01 aus. Es liegt als Standardzertifikat bei Traefik, Spiele erhalten daher keinen Zugriff auf den privaten Schlüssel.

### Versionen

| Komponente | Festlegung |
|---|---|
| Java | 21 |
| Spring Boot | 4.2.x, kostenlose Updates bis 31.12.2027. 4.0 läuft am 31.12.2026 aus |
| Spring Modulith | 2.2.x |
| Fabric8 Kubernetes Client | 8.0.x |
| Build | Maven (Backend), npm (Frontend) |

Fabric8 nutzt ab Version 8 wie Spring Boot 4 Jackson 3. Ein Test prüft, dass beide mit derselben Jackson-Version arbeiten. Genaue Patchversionen stehen in `backend/pom.xml` und `frontend/package-lock.json`.

## 3. Module

```mermaid
flowchart TD
    lobby --> registry
    lobby --> session
    lobby --> user
    session --> registry
    session --> user
    session --> orchestrator
    session -. Ereignisse .-> lobby
    session -. Ereignisse .-> statistics
```

| Modul | Verantwortung | Kennt nicht |
|---|---|---|
| `user` | Profil, Verknüpfung mit Keycloak, später Freunde | Spiele, Lobbys |
| `registry` | Spiele, Versionen, Manifestprüfung, Digest-Auflösung, Freigabe | Laufende Partien |
| `lobby` | Lobbys, Mitglieder, Ready-Status, Host-Rechte, Echtzeitansicht | Kubernetes |
| `session` | Lebenszyklus einer Partie, Einmalcodes, Game API, Ergebnisse, Reconciler | Kubernetes-Details |
| `orchestrator` | Starten, Stoppen und Auflisten von Instanzen | Spieler, Lobbys, Datenbank |
| `statistics` | Ranglisten, Achievements (nach dem MVP) | Interna aller anderen Module |

Zwei Abweichungen vom Briefing:

- **`session` kommt hinzu.** Der Orchestrator soll reine Infrastruktur bleiben. Fachlicher Ablauf und Game Contract brauchen einen eigenen Ort.
- **Das Developer Portal ist kein Backend-Modul.** Es ist eine Oberfläche über `registry` und später `session`, geschützt durch Rollen.

Regeln:

- Ein Modul nutzt nur die öffentliche API eines anderen, nie dessen Entities, Repositories oder Tabellen.
- Rückmeldungen gegen die Abhängigkeitsrichtung laufen über Ereignisse. Ereignisse, die nicht verloren gehen dürfen, speichert die Event Publication Registry von Spring Modulith.
- Jedes Modul hat ein eigenes PostgreSQL-Schema. Verweise über Modulgrenzen sind IDs ohne Fremdschlüssel.
- Ein Test prüft die Modulgrenzen bei jedem Build.

## 4. Repository-Struktur

```text
gamehub/
├── ARCHITECTURE.md
├── PLAN.md
├── CLAUDE.md
├── compose.yaml                  PostgreSQL, Keycloak, Traefik für lokale Entwicklung
├── local/                        Keycloak-Realm mit Testbenutzern
├── scripts/
├── backend/
│   ├── pom.xml
│   └── src/main/java/dev/gamehub/
│       ├── user/
│       ├── registry/
│       ├── lobby/
│       ├── session/
│       ├── orchestrator/
│       │   ├── kubernetes/
│       │   └── docker/
│       ├── statistics/
│       └── platform/             Security, Fehlerformat, Konfiguration
├── frontend/
│   └── src/
│       ├── api/                  Typen, generiert aus OpenAPI
│       ├── features/             catalog, lobby, profile, admin, developer
│       └── ui/                   Gemeinsame Bausteine
├── contracts/
│   ├── game-manifest/v1.schema.json
│   ├── game-api/v1.openapi.yaml
│   ├── GAME_CONTRACT.md          Anleitung für Spieleentwickler
│   └── mock-hub/                 Simulierter Hub zum Entwickeln und Prüfen
└── docs/adr/

gamehub-quiz-battle/              Eigenes Repository, kein Code aus dem Hub

gitops/                           Eigenes Repository für den ganzen Cluster
```

Das Quiz bindet den Vertrag nur über das veröffentlichte Dokument und den Mock-Hub ein. Braucht es Code aus dem Hub-Repository, ist der Vertrag unvollständig.

### 4.1 Zentrales GitOps-Repository

```text
gitops/
├── bootstrap/                    Einstiegspunkt für Argo CD
├── projects/                     AppProject je Projekt: erlaubte Quellen und Namespaces
├── infrastructure/               cert-manager, Sealed Secrets, Traefik, Keycloak
└── apps/
    ├── gamehub/
    │   ├── hub/                  Deployment, RBAC, NetworkPolicies
    │   ├── postgres/
    │   └── games-namespace/      Quota, LimitRange, NetworkPolicies
    └── <weiteres-projekt>/
```

| Namespace | Inhalt |
|---|---|
| `argocd`, `cert-manager`, `sealed-secrets` | Gemeinsame Infrastruktur |
| `keycloak` | Keycloak mit eigener Datenbank |
| `gamehub` | Hub und seine Datenbank |
| `gamehub-games` | Nur kurzlebige Spielinstanzen |
| `<projekt>` | Je weiteres Projekt mindestens einer |

- Namespaces trennen allein nur organisatorisch. Jedes Projekt bekommt zusätzlich eine `ResourceQuota`, eine NetworkPolicy, die standardmäßig alles sperrt, und ein `AppProject`.
- Ein `AppProject` erlaubt nur die eigenen Namespaces und keine clusterweiten Ressourcen. Namespaces, Quotas und andere clusterweite Ressourcen verwaltet ausschließlich die Infrastruktur.
- Ein weiteres Projekt braucht einen Ordner unter `apps/` und einen Eintrag unter `projects/`. Bestehende Projekte ändern sich dabei nicht.
- Was Argo CD bereits verwaltet, wird vor der Umstellung erfasst und übernommen, nicht überschrieben.

## 5. Ablauf einer Partie

```mermaid
sequenceDiagram
    participant S as Browser
    participant H as GameHub
    participant K as Kubernetes
    participant G as Spielinstanz
    S->>H: Host startet das Spiel
    H->>H: Partie STARTING und Teilnehmer speichern
    H-->>S: 202 Accepted
    H->>K: Secret, Pod, Service, Ingress anlegen
    G-->>K: Health Check erfolgreich
    H->>H: Partie RUNNING
    H-->>S: WebSocket, Partie bereit
    S->>H: Einmalcode anfordern
    H-->>S: Adresse mit Code im Fragment
    S->>G: Weiterleitung
    G->>H: Code einlösen
    H-->>G: Spieler-ID und Anzeigename
    loop alle 15 Sekunden
        G->>H: Heartbeat
    end
    G->>H: Ergebnis übermitteln
    H-->>S: Lobby zeigt Ergebnis
    H->>K: Nach 60 Sekunden aufräumen
```

### 5.1 Zustände

```mermaid
stateDiagram-v2
    [*] --> STARTING
    STARTING --> RUNNING: Instanz bereit
    STARTING --> FAILED: Fehler oder Zeitlimit
    STARTING --> ABORTED: Host bricht ab
    RUNNING --> COMPLETED: Ergebnis erhalten
    RUNNING --> ABORTED: Absturz, Zeitlimit oder Abbruch
    COMPLETED --> [*]
    FAILED --> [*]
    ABORTED --> [*]
```

Endzustände sind endgültig. Ob Ressourcen freigegeben sind, steht getrennt in `resources_released_at`. Ein Fehler beim Aufräumen verändert so nie das Spielergebnis.

Gründe für ein Ende ohne Ergebnis: `CAPACITY_EXHAUSTED`, `IMAGE_UNAVAILABLE`, `START_TIMEOUT`, `INSTANCE_CRASHED`, `HEARTBEAT_LOST`, `MAX_DURATION_REACHED`, `NOBODY_JOINED`, `CANCELLED_BY_HOST`, `ABORTED_BY_GAME`.

### 5.2 Reconciler

Ein Prozess im Modul `session` vergleicht alle zwei Sekunden Soll und Ist:

| Partie in der Datenbank | Instanz | Aktion |
|---|---|---|
| `STARTING` | fehlt oder unvollständig | Fehlende Ressourcen anlegen |
| `STARTING` | bereit und über Traefik erreichbar | Auf `RUNNING` setzen |
| `STARTING` | fehlgeschlagen oder Zeitlimit überschritten | Auf `FAILED` setzen |
| `RUNNING` | fehlt oder abgestürzt | Auf `ABORTED` setzen, **nie** neu starten |
| `RUNNING` | Heartbeat oder Höchstdauer überschritten | Auf `ABORTED` setzen |
| beendet, Nachlaufzeit vorbei | vorhanden | Löschen |
| unbekannt | vorhanden | Löschen |

Idempotenz:

- **Start:** Ein eindeutiger Teilindex erlaubt je Lobby nur eine aktive Partie. Ein zweiter Start liefert die vorhandene zurück.
- **Anlegen:** Ressourcennamen folgen aus der Session-ID (`gs-<uuid ohne Bindestriche>`). „Existiert bereits“ gilt als Erfolg.
- **Löschen:** „Nicht gefunden“ gilt als Erfolg.

Verhalten bei einem Ausfall des Hubs:

- Laufende Spiele laufen weiter und wiederholen Heartbeat und Ergebnis.
- Die Heartbeat-Frist zählt ab dem späteren Zeitpunkt aus letztem Heartbeat und Hub-Start. Sonst würde jedes Hub-Deployment alle Partien abbrechen.
- `activeDeadlineSeconds` beendet Pods auch dann, wenn der Hub dauerhaft ausfällt.

### 5.3 Zeitlimits

| Grenze | Startwert |
|---|---|
| Start bis bereit, einschließlich Image-Download | 180 s |
| Gültigkeit des Einmalcodes | 60 s |
| Heartbeat-Intervall / Frist | 15 s / 60 s |
| Niemand tritt bei | 5 min |
| Nachlaufzeit für die Ergebnisanzeige | 60 s |
| Höchstdauer | Wert aus dem Manifest, höchstens 240 min |

## 6. Game Contract v1

Ein Spiel ist **ein Container**, der auf einem Port sein Frontend und Backend ausliefert. Maßgeblich werden JSON-Schema und OpenAPI-Datei in `contracts/`.

### 6.1 Manifest

```json
{
  "contractVersion": "1",
  "id": "quiz-battle",
  "name": "Quiz Battle",
  "version": "1.0.0",
  "image": "ghcr.io/developer/quiz-battle:1.0.0",
  "minPlayers": 2,
  "maxPlayers": 8,
  "port": 8080,
  "healthEndpoint": "/health",
  "resources": {
    "cpu": "250m",
    "memory": "256Mi"
  },
  "maxSessionDurationMinutes": 120
}
```

Gegenüber dem Beispiel aus dem Briefing kommt nur `contractVersion` hinzu. Beschreibung und Vorschaubild gehören nicht ins Manifest, damit Textkorrekturen keine neue Version und keine neue Freigabe brauchen.

### 6.2 Umgebungsvariablen

| Variable | Inhalt |
|---|---|
| `PORT` | Port aus dem Manifest |
| `GAMEHUB_API_URL` | Basisadresse der Game API einschließlich Version |
| `GAMEHUB_INSTANCE_TOKEN` | Zugang zur Game API, nur für diese Partie |
| `GAMEHUB_SESSION_ID` | ID der Partie |
| `GAMEHUB_PUBLIC_URL` | Öffentliche Adresse dieser Instanz, für Origin-Prüfungen |
| `GAMEHUB_RETURN_URL` | Adresse der Lobby für den Rückweg |

### 6.3 Game API

Alle Aufrufe gehen vom Spiel-Backend an den Hub, mit `Authorization: Bearer <GAMEHUB_INSTANCE_TOKEN>`. Die Partie ergibt sich aus dem Token. Ein Spiel kann daher keine fremde Partie ansprechen.

| Aufruf | Zweck |
|---|---|
| `GET /game-api/v1/session` | Partie, Teilnehmer und spätestes Ende |
| `POST /game-api/v1/tickets/redeem` | Einmalcode gegen Spieleridentität tauschen |
| `POST /game-api/v1/heartbeat` | Lebenszeichen, Antwort enthält `CONTINUE` oder `SHUTDOWN` |
| `PUT /game-api/v1/result` | Spielende und Ergebnis in einem Aufruf |

Spielende und Ergebnis sind bewusst **ein** Aufruf. So gibt es keinen Zustand „beendet, aber Ergebnis fehlt“.

Antwort auf `GET /session`:

```json
{
  "sessionId": "6f1c0b0e-3b0a-4a53-9f3f-0d6a4f2f7a11",
  "gameId": "quiz-battle",
  "gameVersion": "1.0.0",
  "endsAt": "2027-01-10T21:30:00Z",
  "players": [
    { "playerId": "p_8Kx2", "displayName": "Mia", "host": true },
    { "playerId": "p_Qz71", "displayName": "Jonas", "host": false }
  ]
}
```

Anfrage an `PUT /result`:

```json
{
  "outcome": "COMPLETED",
  "players": [
    { "playerId": "p_8Kx2", "placement": 1, "score": 1200 },
    { "playerId": "p_Qz71", "placement": 2, "score": 950 }
  ]
}
```

- Bei `COMPLETED` muss jeder Teilnehmer genau einmal vorkommen. Gleichstände sind erlaubt, `score` ist optional.
- Bei `ABORTED` entfällt `players`, `reason` ist Pflicht.
- Dieselbe Meldung noch einmal ergibt `200`, eine abweichende `409`.
- `playerId` gilt nur für diese Partie. Spiele erhalten weder E-Mail noch Hub- oder Keycloak-ID.

### 6.4 Pflichten eines Spiels

1. Image ist öffentlich und läuft als Nicht-Root mit **numerischer** `USER`-Angabe.
2. Dateisystem ist schreibgeschützt, nur `/tmp` ist beschreibbar.
3. Der Health-Endpunkt antwortet erst mit `200`, wenn Spieler beitreten können.
4. Die Startseite `/` liest `#gamehub_ticket=…`, entfernt es aus der Adresszeile und schickt es an das eigene Backend.
5. Das eigene Backend löst den Code ein und führt danach eine eigene Spielersitzung. Neuladen darf keinen neuen Code erfordern.
6. Cookies nutzen das Präfix `__Host-`, WebSockets prüfen den `Origin`-Header.
7. Heartbeat alle 15 Sekunden. Bei Hub-Fehlern weiterspielen und mit Wartezeit wiederholen, das Ergebnis mindestens fünf Minuten lang.
8. Kein Internetzugriff aus dem Backend, kein dauerhafter Speicher.
9. Unbekannte JSON-Felder ignorieren.

### 6.5 Versionierung

Neue optionale Felder und Endpunkte sind innerhalb von v1 erlaubt. Alles, was ein bestehendes Spiel brechen könnte, führt zu v2 unter eigenem Pfad. Der Hub bietet alte und neue Version parallel an und gibt jeder Instanz die Adresse passend zu ihrer `contractVersion`.

## 7. Spiel registrieren und freigeben

```mermaid
stateDiagram-v2
    [*] --> SUBMITTED: Manifest gültig, Digest aufgelöst
    SUBMITTED --> APPROVED: Admin gibt frei
    SUBMITTED --> REJECTED: Admin lehnt ab
    APPROVED --> RETIRED: Version zurückgezogen
    REJECTED --> [*]
    RETIRED --> [*]
```

1. Ein Entwickler reicht ein Manifest ein.
2. Der Hub prüft Schema, Ressourcenobergrenzen und ob die Registry erlaubt ist.
3. Der Hub löst das Tag **bei der Einreichung** zum Digest auf und speichert ihn unveränderlich. Der Admin gibt genau diesen Digest frei. Ein später verschobenes Tag hat keine Wirkung.
4. Nach der Freigabe wird die Version aktiv. Neue Partien nutzen sie sofort, laufende bleiben auf ihrer Version.
5. Ein deaktiviertes Spiel startet keine neuen Partien, laufende enden regulär.

Die Liste erlaubter Registries (Start: `ghcr.io`, `docker.io`, `quay.io`) ist Konfiguration. Sie verhindert auch, dass jemand den Hub über die Image-Angabe interne Adressen aufrufen lässt.

**Restrisiko:** Löscht ein Entwickler sein Image, schlägt der Start mit `IMAGE_UNAVAILABLE` fehl. Abhilfe wäre später eine Kopie in der eigenen Registry.

## 8. Sicherheit

### 8.1 Browser

Hub und Spiele teilen sich eine Elterndomain. `SameSite`-Cookies unterscheiden sie deshalb nicht, und ein Spiel kann Cookies für `example.com` setzen. Gegenmaßnahmen im Hub:

- Session-Cookie `__Host-GAMEHUB` mit `Secure`, `HttpOnly`, `SameSite=Lax`. Ein Spiel kann es weder lesen noch überschreiben.
- CSRF-Token liegt in der **Server-Session** und wird per API ausgeliefert. Das übliche Verfahren mit CSRF-Cookie wäre hier angreifbar, weil eine Nachbar-Subdomain Cookies setzen kann.
- Schreibende Anfragen und WebSocket-Verbindungen akzeptiert der Hub nur mit seiner eigenen Origin.
- Keine CORS-Freigabe für Spieladressen.
- Content Security Policy mit `frame-ancestors 'none'`.

**Restrisiko:** Ein bösartiges Spiel könnte Keycloak störende Cookies unterschieben und so Anmeldungen verhindern. Bei vertrauenswürdigen Entwicklern ist das vertretbar. Vor einer Öffnung für fremden Code müssen Spiele auf eine eigene Domain umziehen. Das ist nur eine Konfigurationsänderung.

Dasselbe Risiko betrifft alle anderen Projekte unter derselben Hauptdomain. Kommen dort weitere hinzu, sollten die Spiele ebenfalls eine eigene Domain erhalten.

### 8.2 Zugangsdaten

| Zugang | Inhaber | Gültigkeit | Schutz |
|---|---|---|---|
| Keycloak-Tokens | Nur Hub-Backend | Laut Keycloak | Verlassen den Server nie |
| Session-Cookie | Browser | Bis Abmeldung oder Ablauf | `__Host-`, `HttpOnly` |
| Einmalcode | Browser, dann Spiel | 60 s, einmalig | 256 Bit Zufall, nur als Hash gespeichert, an Partie und Spieler gebunden |
| Instanz-Token | Spiel-Backend | Solange die Partie aktiv ist | Aus Session-ID und Serverschlüssel per HMAC abgeleitet |

- Der Einmalcode steht im URL-Fragment. Browser senden es nicht an Server, es landet also nicht in Access-Logs oder Referern.
- Das Einlösen ist ein einziges atomares `UPDATE`. Zwei gleichzeitige Versuche können nicht beide gelingen.
- Das abgeleitete Instanz-Token macht den Start wiederholbar, ohne Token im Klartext in der Datenbank zu speichern.

### 8.3 Kubernetes

| Bereich | Umsetzung |
|---|---|
| Namespaces | `gamehub` für den Hub, `gamehub-games` nur für Instanzen. Übersicht aller Namespaces: Abschnitt 4.1 |
| RBAC | `Role` nur in `gamehub-games`: Pods, Services, Ingresses und Secrets anlegen, lesen, löschen; Events und später Pod-Logs lesen. Keine `ClusterRole` |
| Pod Security | Namespace erzwingt das Profil `restricted` |
| Container | Nicht-Root, alle Capabilities entfernt, `seccompProfile: RuntimeDefault`, Dateisystem schreibgeschützt |
| ServiceAccount | Eigener Account ohne Rechte, `automountServiceAccountToken: false` |
| Ressourcen | Limits je Pod aus dem Manifest, dazu `ResourceQuota` und `LimitRange` |
| Eingehend | Nur von Traefik |
| Ausgehend | Nur DNS und Port 8081 des Hubs. Kein Internet, keine Datenbank, keine Kubernetes API |
| Game API | Eigener Port 8081, nicht über Traefik erreichbar |

Aufräumen: Das Secret einer Instanz wird zuerst angelegt und ist `ownerReference` von Pod, Service und Ingress. Wird es gelöscht, entfernt Kubernetes den Rest.

Argo CD verwaltet den Namespace und seine Regeln, nicht die Instanzen. Instanzen tragen nur eigene Labels (`gamehub.dev/…`) und nie `app.kubernetes.io/instance`, damit Argo CD sie nicht als eigene Ressourcen ansieht.

### 8.4 Rollen

`PLAYER` (Standard), `DEVELOPER` (eigene Spiele einreichen), `ADMIN` (freigeben, deaktivieren, Partien abbrechen). Die Rollen kommen aus Keycloak. Zusätzlich prüft jedes Modul, ob der Zugriff auf das konkrete Objekt erlaubt ist.

## 9. Datenmodell

Alle Zeiten in UTC, Primärschlüssel sind UUIDs.

**`user_account.app_user`**
`id`, `keycloak_subject` (eindeutig), `display_name`, `created_at`, `last_login_at`

**`registry.game`**
`id`, `slug` (eindeutig, entspricht `id` im Manifest), `name`, `description`, `owner_user_id`, `status` (`ACTIVE`, `DISABLED`), `active_version_id`

**`registry.game_version`**
`id`, `game_id`, `version`, `contract_version`, `image_reference`, `image_digest`, `min_players`, `max_players`, `port`, `health_endpoint`, `cpu_millis`, `memory_mib`, `max_duration_minutes`, `status`, `submitted_by`, `submitted_at`, `reviewed_by`, `reviewed_at`, `review_note`
Eindeutig: (`game_id`, `version`)

**`registry.game_image`**
`game_id`, `content_type`, `data`, `updated_at`. Vorschaubild, höchstens 1 MB. Ein Objektspeicher lohnt sich im MVP nicht.

**`lobby.lobby`**
`id`, `game_id`, `host_user_id`, `invite_code` (eindeutig), `visibility`, `status` (`OPEN`, `IN_GAME`, `CLOSED`), `revision`, `created_at`, `last_activity_at`

**`lobby.lobby_member`**
`lobby_id`, `user_id` (eindeutig, also eine Lobby je Spieler), `ready`, `joined_at`

**`session.game_session`**
`id`, `lobby_id`, `game_id`, `game_version_id`, `status`, `end_reason`, `created_at`, `started_at`, `last_heartbeat_at`, `deadline_at`, `ended_at`, `resources_released_at`
Eindeutig: `lobby_id`, sofern `status` `STARTING` oder `RUNNING` ist

**`session.session_participant`**
`session_id`, `user_id`, `player_id`, `display_name`, `host`, `joined_at`, `placement`, `score`

**`session.join_ticket`**
`token_hash`, `session_id`, `user_id`, `expires_at`, `used_at`

Dazu kommen technische Tabellen für Spring Session und Spring Modulith. Freundschaften, Ranglisten und Achievements folgen mit ihren Arbeitspaketen. Ranglisten lassen sich aus den gespeicherten Ergebnissen nachträglich berechnen.

## 10. Hub-API

Basis `/api/v1`, Anmeldung über das Session-Cookie. Die OpenAPI-Beschreibung wird aus dem Code erzeugt, daraus die TypeScript-Typen.

| Aufruf | Zweck | Zugriff |
|---|---|---|
| `GET /me` | Eigenes Profil, Rollen, CSRF-Token | angemeldet |
| `PATCH /me` | Anzeigename ändern | angemeldet |
| `GET /me/sessions` | Eigene Spielhistorie | angemeldet |
| `GET /games`, `GET /games/{slug}` | Katalog und Details | öffentlich |
| `POST /lobbies` | Lobby erstellen | angemeldet |
| `POST /lobbies/join` | Per Einladungscode beitreten | angemeldet |
| `GET /lobbies/{id}` | Lobby ansehen | Mitglied |
| `PUT /lobbies/{id}/members/me/ready` | Ready-Status setzen | Mitglied |
| `DELETE /lobbies/{id}/members/me` | Verlassen | Mitglied |
| `DELETE /lobbies/{id}/members/{userId}` | Spieler entfernen | Host |
| `POST /lobbies/{id}/start` | Partie starten, Antwort `202` | Host |
| `POST /sessions/{id}/ticket` | Einmalcode und Zieladresse holen | Teilnehmer |
| `POST /sessions/{id}/cancel` | Partie abbrechen | Host, Admin |
| `POST /developer/games` | Spiel anlegen | Developer |
| `PATCH /developer/games/{slug}` | Texte und Vorschaubild ändern | Eigentümer |
| `POST /developer/games/{slug}/versions` | Manifest einreichen | Eigentümer |
| `GET /admin/versions?status=SUBMITTED` | Offene Freigaben | Admin |
| `POST /admin/versions/{id}/approve` | Freigeben | Admin |
| `POST /admin/versions/{id}/reject` | Ablehnen mit Begründung | Admin |
| `PUT /admin/games/{slug}/status` | Aktivieren oder deaktivieren | Admin |

**Echtzeit:** `GET /ws/lobbies/{id}` sendet nach jeder Änderung den vollständigen Lobbyzustand mit `revision`. Nach einem Verbindungsabbruch genügt neu verbinden. Den Einmalcode holt jeder Client selbst, er wird nie über den WebSocket verteilt.

**Fehler:** `application/problem+json` nach RFC 9457 mit zusätzlichem, stabilem Feld `code`:

```json
{
  "type": "https://hub.example.com/problems/lobby-not-ready",
  "title": "Lobby ist noch nicht startbereit",
  "status": 409,
  "code": "LOBBY_NOT_READY",
  "detail": "2 von 4 Spielern sind nicht bereit."
}
```

**Lobby-Regeln:**

- Start nur, wenn alle bereit sind und die Spielerzahl zur aktiven Version passt.
- Verlässt der Host die Lobby, übernimmt das dienstälteste Mitglied. Ist niemand mehr da, wird sie geschlossen.
- Nach einer Partie ist die Lobby wieder offen und der Ready-Status zurückgesetzt.
- Einladungscodes haben acht Zeichen ohne verwechselbare Buchstaben. Beitrittsversuche sind begrenzt.

## 11. Orchestrator-Schnittstelle

```java
public interface GameInstanceOrchestrator {
    void ensureStarted(InstanceSpec spec);
    void ensureStopped(SessionId sessionId);
    List<InstanceSnapshot> listInstances();
}
```

| | Kubernetes | Docker (lokal) |
|---|---|---|
| Technik | Fabric8 | Docker Engine API |
| Routing | Ingress | Container-Labels für Traefik |
| Adresse | `https://gs-<id>.play.example.com` | `http://gs-<id>.play.localhost:8088` |
| Weg zum Hub | Service, Port 8081 | `host.docker.internal:8081` |
| Tests | K3s in Testcontainers | Docker in der CI |

Beide Adapter bestehen dieselbe Testsuite. Images auf dem eigenen Rechner ohne Digest sind nur im lokalen Profil erlaubt.

## 12. Betrieb

- **Auslieferung:** GitHub Actions testet, baut das Image, veröffentlicht es auf GHCR und trägt den neuen Digest im Repository `gitops` ein. Argo CD rollt aus. Der Schlüssel der CI darf nur in `gitops` schreiben. Weil er damit den ganzen Cluster beeinflussen könnte, liegt er in einem GitHub-Environment, das nur `main` nutzen darf.
- **Unterbrechung:** Durch `Recreate` ist der Hub beim Deployment kurz nicht erreichbar. Partien laufen weiter, Anmeldungen bleiben dank Spring Session in PostgreSQL erhalten.
- **Sicherung:** Täglicher `pg_dump` außerhalb des Clusters. Die Wiederherstellung wird vor dem MVP-Abschluss einmal geprobt.
- **Beobachtung:** Strukturierte Logs mit `sessionId`, Metriken über Actuator: Startdauer, aktive Partien, Fehler je Grund.
- **Datenschutz:** Beim Löschen eines Kontos werden Teilnahmen anonymisiert, Ergebnisse der Mitspieler bleiben erhalten.

### 12.1 Betrieb auf einem VPS

Plattform und Spiele teilen sich einen Server. Fällt er aus, enden alle laufenden Partien. Für das MVP ist das akzeptiert.

**Speicherbedarf**, grobe Schätzung, wird in Arbeitspaket 0.3 gemessen:

| Bestandteil | RAM |
|---|---|
| Betriebssystem, K3s, Traefik | 1,0 bis 1,5 GB |
| Argo CD | 0,5 bis 1,0 GB |
| Keycloak | 0,8 bis 1,2 GB |
| Hub | 0,5 bis 0,8 GB |
| PostgreSQL, cert-manager, Sealed Secrets | 0,5 bis 0,8 GB |
| **Plattform gesamt** | **3,3 bis 5,3 GB** |

Empfohlen sind 8 GB RAM und 4 vCPU, gerechnet nur für den GameHub. Weitere Projekte kommen hinzu. Mit 2 GB Quota für Spiele passen höchstens acht Partien zu je 256 MB. Mit 4 GB RAM ist die Plattform voraussichtlich nicht sinnvoll zu betreiben.

- **Vorrang der Plattform:** Plattform-Pods bekommen eine höhere `PriorityClass` und feste Speicheranforderungen. Die Quota begrenzt, was Spiele insgesamt belegen dürfen.
- **Firewall:** Öffentlich sind nur die Ports 80 und 443. SSH nur mit Schlüssel. Die Kubernetes API (6443) und Argo CD sind nur über VPN, SSH-Tunnel oder feste IP-Adressen erreichbar.
- **Speicherplatz:** Alte Spiel-Images entfernt Kubernetes automatisch. Eine Warnung meldet knappen Platz, bevor PostgreSQL betroffen ist.
- **Sicherung:** Snapshots des Anbieters ersetzen den `pg_dump` außerhalb des Servers nicht. Der Schlüssel von Sealed Secrets wird ebenfalls extern gesichert, sonst sind die Secrets nach einem Neuaufbau nicht mehr lesbar.

## 13. Technische Risiken

| Risiko | Auswirkung | Umgang |
|---|---|---|
| Wildcard-Zertifikat braucht einen DNS-Anbieter mit API | Spiele nicht per HTTPS erreichbar | Arbeitspaket 0.3, vor allem anderen |
| Hub erreicht Keycloak oder Spieladressen im Cluster nicht über die öffentliche Adresse | Anmeldung oder Erreichbarkeitsprüfung scheitert | Prüfung in 0.3 |
| NetworkPolicies greifen in K3s erst kurz nach dem Pod-Start | Kurzes Zeitfenster ohne Sperre | Messen in 0.3. Datenbank und Hub schützen sich zusätzlich mit eigenen Regeln |
| Erster Image-Download dauert zu lange | `START_TIMEOUT` beim ersten Start | 180 s Frist, später Vorabladen bei der Freigabe |
| Image passt nicht zur Prozessorarchitektur der Nodes | Start schlägt fehl | Plattform bei der Einreichung prüfen |
| Der VPS fällt aus oder ist zu klein | Plattform und alle Partien betroffen | Quota, Vorrang der Plattform, geprobte Wiederherstellung |
| Cluster ausgelastet | Kein Start möglich | Quota, klare Meldung `CAPACITY_EXHAUSTED` |
| Spiel meldet falsche Ergebnisse | Verfälschte Ranglisten | Im MVP akzeptiert, Entwickler sind vertrauenswürdig |
| Vertrag erweist sich als unpraktisch | Teure Änderungen | Quiz und zweites Spiel nutzen ihn, bevor v1 eingefroren wird |

## 14. Noch offen

Diese Punkte blockieren die Freigabe nicht. Benötigt werden sie zum genannten Arbeitspaket.

| Frage | Benötigt für |
|---|---|
| Name der Domain und DNS-Anbieter | 0.3 |
| RAM, vCPU, Speicherplatz und Prozessorarchitektur des VPS, daraus folgt die Quota | 0.3 |
| GitHub-Account oder -Organisation und Repository-Namen, auch für `gitops` | 0.1 |
| Was Argo CD bereits verwaltet und aus welchem Repository | 0.4 |
| SMTP-Zugang für E-Mail-Bestätigung und Passwort-Reset | 6.1 |
| Ziel für Datenbanksicherungen | 6.1 |
