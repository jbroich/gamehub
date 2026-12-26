# GameHub

Modular platform for multiplayer browser games. Games are standalone containers from independent repositories and are registered without any change to the hub.

- [Architecture](ARCHITECTURE.md)
- [Implementation plan](PLAN.md)
- [Development guidelines](CLAUDE.md)
- [Architecture decisions](docs/adr/)
- [Glossary](GLOSSARY.md)
- [Guide for game developers](contracts/GAME_CONTRACT.md)

## Local Environment

Requirement: Docker with Compose, on Windows Docker Desktop.

```sh
docker compose up --wait
```

| Service | Address | Credentials |
|---|---|---|
| PostgreSQL | `localhost:5432`, database `gamehub` | `gamehub` / `gamehub-local` |
| Keycloak | http://localhost:8180 | `admin` / `admin-local` |
| Traefik for game instances | `http://gs-<id>.play.localhost:8088` | |

Test users in the `gamehub` realm, each with their username as password: `mia` and `jonas` (players), `dev` (developer), `admin` (admin). All credentials are only valid locally, and the services are only reachable from your own machine.

- Stop: `docker compose down`
- Reset the database: `docker compose down --volumes`
- Reload the realm: `docker compose up --wait --force-recreate keycloak`. Users created in Keycloak are lost.
- Check the environment (Bash with `curl` and `jq`): `./scripts/check-local-env.sh`

## Backend

Requirement: JDK 21.

```sh
cd backend
./mvnw verify
./mvnw spring-boot:run
```

On Windows, use `mvnw.cmd` instead of `./mvnw`.

## Frontend

Requirement: Node.js 22.13 or later.

```sh
cd frontend
npm ci
npm run dev
```

`npm run check` runs the format check, lint, tests and build.

## Game Contract

Requirement: Node.js 22.13 or later.

```sh
cd contracts
npm ci
npm run check
```

This validates the manifest schema, the Game API and every example, including those in the guide. It also tests the mock hub.

`npm run test:container` checks real game containers with the mock hub and needs Docker. How game developers use the mock hub is described in the [guide](contracts/GAME_CONTRACT.md#build-and-test-without-the-gamehub).
