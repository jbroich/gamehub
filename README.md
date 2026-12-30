# GameHub

Modular platform for multiplayer browser games. Games are standalone containers from independent repositories and are registered without any change to the hub.

- [Architecture](ARCHITECTURE.md)
- [Implementation plan](PLAN.md)
- [Development guidelines](CLAUDE.md)
- [Architecture decisions](docs/adr/)
- [Glossary](GLOSSARY.md)
- [Guide for game developers](contracts/GAME_CONTRACT.md)

Published under the [MIT License](LICENSE).

## Local Environment

Requirement: Docker with Compose, on Windows Docker Desktop.

```sh
docker compose up --wait
```

| Service                    | Address                              | Credentials                 |
| -------------------------- | ------------------------------------ | --------------------------- |
| PostgreSQL                 | `localhost:5432`, database `gamehub` | `gamehub` / `gamehub-local` |
| Keycloak                   | http://localhost:8180                | `admin` / `admin-local`     |
| Traefik for game instances | `http://gs-<id>.play.localhost:8088` |                             |

Test users in the `gamehub` realm: `mia` and `jonas` (players), `dev` (developer), `admin` (admin). The password is the username followed by `-local`, for example `mia-local`. All credentials are only valid locally, and the services are only reachable from your own machine.

Nobody can register. To create an account, log in as `admin`, open **Leute** and use the link in a private window.

- Stop: `docker compose down`
- Reset the database: `docker compose down --volumes`
- Reload the realm: `docker compose up --wait --force-recreate keycloak`. Users created in Keycloak are lost.
- Check the environment (Bash with `curl` and `jq`): `./scripts/check-local-env.sh`

### GameHub appearance

The hub is dark until you choose light mode in the menu of your account, or with
the sun button on the pages for an invitation and a new password. The hub
remembers your choice in this browser. The lobby and the workshop are always dark, and so is the
Keycloak login page.

`frontend/public/mascot.webp` is a still picture of the robot on the start page,
which `frontend/src/features/catalog/robot` calculates without WebGL. If you change
the robot, replace the picture as well. The login page and the start page would
otherwise show different ones.

### GameHub login theme

Open the login from the hub to preview the theme in German or English. Only the
`gamehub` realm uses it. The forms and authentication flow come from Keycloak's
`keycloak.v2` theme. The styles and translations live in `local/themes/gamehub/login`.
Compose and the login tests mount or copy `frontend/public` as `resources/brand`
and `frontend/src/ui/tokens.css` as `resources/tokens.css` inside the theme.
No frontend build is required.

## Backend

Requirement: JDK 21.

```sh
cd backend
./mvnw verify
./mvnw spring-boot:run
```

The tests need Docker, they start their own PostgreSQL and Keycloak. `spring-boot:run` needs the local environment from above and uses the profile `local`. The hub listens on port 8080 for players and on port 8081 for games.

Locally, the hub starts games as Docker containers with names that begin with `gs-`. It removes them on its own. If you stop the hub while a game is running, start it again or remove them yourself, because `docker compose down` cannot remove their network otherwise:

```sh
docker rm --force $(docker ps --all --quiet --filter label=gamehub.dev/hub=local)
```

After a change to the API, update its description and the types of the frontend:

```sh
./mvnw test -Dtest=OpenApiTest -Dopenapi.update=true
cd ../frontend && npm run generate:api
```

On Windows, use `mvnw.cmd` instead of `./mvnw`.

## Frontend

Requirement: Node.js 22.13 or later.

```sh
cd frontend
npm ci
npm run dev
```

Then open http://localhost:5173. The development server forwards requests to the hub. The login needs a browser that accepts secure cookies on `localhost`, such as Chrome, Edge or Firefox. Safari does not.

`npm run check` runs the format check, lint, tests and build.

`npm run e2e` lets two players log in, play a published game and see its result in a real browser. It needs the local environment from above and, once, `npx playwright install chromium`. It starts the hub and the development server itself, unless they are running already. On Windows, start the hub yourself before.

## Image

Frontend and backend ship in one image ([ADR 009](docs/adr/009-frontend-in-the-hub-image.md)). Build both, then the image, and check that it starts:

```sh
(cd frontend && npm ci && npm run build)
(cd backend && ./mvnw package -DskipTests)
docker build --tag gamehub:local backend
./scripts/check-image.sh gamehub:local
```

After every merge to `main`, GitHub Actions publishes it as `ghcr.io/<owner>/gamehub` and writes its digest into the `gitops` repository with `scripts/deliver.sh`. The image contains no settings for a cluster and no secrets, both come from environment variables.

## Private Images

Without any configuration, the hub only loads public images of games. With an account of its own, it can also load private ones that developers let this account read ([ADR 033](docs/adr/033-private-images.md)). The account must not be able to read anything else. For `ghcr.io`, the password is a classic token with the scope `read:packages`.

The hub gets the login through environment variables:

| Variable                             | Contents            |
| ------------------------------------ | ------------------- |
| `GAMEHUB_REGISTRY_LOGINS_0_REGISTRY` | `ghcr.io`           |
| `GAMEHUB_REGISTRY_LOGINS_0_USERNAME` | Name of the account |
| `GAMEHUB_REGISTRY_LOGINS_0_PASSWORD` | Its token           |

The instances need it as well:

- In the cluster, as a Secret of the type `kubernetes.io/dockerconfigjson` with the name `game-images` in the namespace of the games.
- Locally, as the same three variables with `GAMEHUB_DOCKER_REGISTRYLOGINS_0_` at the beginning.

## Playing Locally

1. Start the local environment, the backend and the frontend as described above.
2. Add a game, once: log in as `dev`, create it under "My games" and submit its manifest. Then log in as `admin` and approve it. `npm run e2e` does the same with the quiz.
3. Log in as `mia` and create a lobby on the page of the game. Open the invite link in another browser or a private window and log in as `jonas`.
4. As soon as `jonas` is ready, `mia` can start the game. The first start takes longer, because Docker loads the image.

## Game Contract

Requirement: Node.js 22.13 or later.

```sh
cd contracts
npm ci
npm run check
```

This validates the manifest schema, the Game API and every example, including those in the guide. It also tests the mock hub.

`npm run test:container` checks real game containers with the mock hub and needs Docker. How game developers use the mock hub is described in the [guide](contracts/GAME_CONTRACT.md#build-and-test-without-the-gamehub).
