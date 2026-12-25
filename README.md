# GameHub

Modulare Plattform für Multiplayer-Browserspiele. Spiele sind eigenständige Container aus unabhängigen Repositories und werden ohne Änderung am Hub registriert.

- [Architektur](ARCHITECTURE.md)
- [Implementierungsplan](PLAN.md)
- [Entwicklungsrichtlinien](CLAUDE.md)
- [Architekturentscheidungen](docs/adr/)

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
