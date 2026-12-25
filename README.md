# GameHub

Modulare Plattform für Multiplayer-Browserspiele. Spiele sind eigenständige Container aus unabhängigen Repositories und werden ohne Änderung am Hub registriert.

- [Architektur](ARCHITECTURE.md)
- [Implementierungsplan](PLAN.md)
- [Entwicklungsrichtlinien](CLAUDE.md)
- [Architekturentscheidungen](docs/adr/)

## Lokale Umgebung

Voraussetzung: Docker mit Compose, unter Windows Docker Desktop.

```sh
docker compose up --wait
```

| Dienst | Adresse | Zugang |
|---|---|---|
| PostgreSQL | `localhost:5432`, Datenbank `gamehub` | `gamehub` / `gamehub-local` |
| Keycloak | http://localhost:8180 | `admin` / `admin-local` |
| Traefik für Spielinstanzen | `http://gs-<id>.play.localhost:8088` | |

Testbenutzer im Realm `gamehub`, Passwort ist jeweils der Benutzername: `mia` und `jonas` (Spieler), `dev` (Entwicklerin), `admin` (Admin). Alle Zugangsdaten gelten nur lokal, die Dienste sind nur vom eigenen Rechner erreichbar.

- Beenden: `docker compose down`
- Datenbank zurücksetzen: `docker compose down --volumes`
- Realm neu laden: `docker compose up --wait --force-recreate keycloak`. In Keycloak angelegte Benutzer gehen dabei verloren.
- Umgebung prüfen (Bash mit `curl` und `jq`): `./scripts/check-local-env.sh`

## Backend

Voraussetzung: JDK 21.

```sh
cd backend
./mvnw verify
./mvnw spring-boot:run
```

Unter Windows `mvnw.cmd` statt `./mvnw`.

## Frontend

Voraussetzung: Node.js 22.13 oder neuer.

```sh
cd frontend
npm ci
npm run dev
```

`npm run check` führt Formatprüfung, Lint, Tests und Build aus.
