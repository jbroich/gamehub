# GameHub: Target Architecture

Status: **Approved on 2026-12-25** · Last updated: 2026-12-26 · Implementation: see [PLAN.md](PLAN.md)

Primary goal: independent developers publish new games without the hub being changed or redeployed. Every decision below is measured against this.

## 1. Decisions

The project owner made these decisions:

| Topic | Decision | Consequence |
|---|---|---|
| Game addresses | Subdomains of the hub domain | To the browser, hub and games are the same *site*. Additional protection: section 8.1 |
| Getting into the game | Redirect to the game page | No iframe, players come back through a return URL |
| Images | Public, or readable for the account of the hub (ADR 033) | One pull secret for private images, no credentials of developers |
| Already in the cluster | Argo CD only | Keycloak, PostgreSQL and cert-manager are set up from scratch |
| GitOps | One central `gitops` repository for the whole cluster, projects separated by namespaces | This repository contains no Kubernetes manifests: section 4.1 |
| Hosting | VPS, assumed to be a single server | No failover, limited resources: section 12.1 |

The following decisions are approved. The [ADRs](docs/adr/) explain the reasoning.

| ADR | Decision | Main alternative and why it was rejected |
|---|---|---|
| 001 | Modular monolith, module boundaries verified by Spring Modulith | Microservices: operational overhead with no benefit at this size |
| 002 | The hub backend holds the Keycloak tokens, the browser only gets a session cookie | Tokens in the browser: readable through XSS |
| 003 | Players enter a game with a one-time code that the game backend redeems | Signed JWT: every game would have to check signature, expiry and reuse correctly on its own |
| 004 | Desired state in PostgreSQL, a reconciler brings Kubernetes in line | Direct call within the request: orphaned instances after a crash |
| 005 | Pod instead of Deployment or Job, `restartPolicy: Never` | Restarting: the game state lives in memory and would be lost anyway |
| 006 | Lobby WebSocket from server to client only, commands go through REST | WebSocket in both directions: a second path for error handling and authorization |
| 007 | One hub replica in the MVP, `Recreate` strategy | Multiple replicas: need a message broker for WebSockets |
| 008 | Standard `Ingress` instead of Traefik `IngressRoute` for games | CRD: unnecessary coupling to Traefik |
| 009 | Frontend and backend ship in one image | Separate web server: a second deployment with no benefit, and both need the same origin anyway |
| 010 | Local orchestration with Docker, routed by Traefik | Local Kubernetes: harder to get started |
| 011 | Sealed Secrets for encrypted secrets in Git | Plaintext secrets created by hand: not reproducible |
| 012 | Reference game in TypeScript | Java: would not prove that the contract is language-independent |
| 013 | Central GitOps repository for all projects in the cluster | Manifests in each project repository: no overall view, no clear place for shared infrastructure |
| 014 | Shared Keycloak with one realm per project, one PostgreSQL per project | Keycloak per project: too much RAM. Shared PostgreSQL: updates and restores affect everyone |
| 015 | Games own their settings and rules, only the placement decides who won | Settings, teams or ranking by score in the hub: every kind of game would need a hub change |
| 016 | The check of the mock hub starts the game through Docker, a script of the game plays it | The developer starts the container: no reliable statement about user and restrictions |
| 017 | No email addresses, neither in the hub nor in Keycloak | Optional address: most players would enter one, so the data would exist anyway |
| 018 | Roles come from tokens that are valid for one minute | Asking Keycloak for every request: slow, and the hub would depend on it all the time |
| 019 | The module `registry` may use `user` | IDs from Keycloak as the owner: every module would depend on the login |
| 020 | A lobby connection ends with the token it was opened with | The hub renews the tokens of open connections: a second way to check logins |
| 021 | Games wait until their network rules take effect | Accept the window of 0.1 seconds: every game could use it |
| 022 | Accounts by invitation only, the hub creates them in Keycloak | Open registration: strangers would use up the few places. Invitations from Keycloak: need email addresses |
| 023 | Automatic updates for games of trusted developers | Starting the tag `latest`: nobody knows what a session played, and there is no way back |
| 024 | Invitations for groups, for 15 minutes and 20 accounts at most | A shared link without a limit: gets around |
| 025 | Leaderboards are calculated from the stored results, with a point for each beaten opponent | Counting wins: unfair with different numbers of players |
| 026 | Achievements and volts are calculated as well | Storing them at the end of a session: the past would not count |
| 027 | The shop only stores purchases and what players wear, lobbies and sessions know nothing about it | Looks in the profile: a cycle between modules |
| 028 | Games may list achievements in the manifest and report them with the result, each brings 50 volts | A call of its own: more effort for games |
| 029 | Lobbies are public for everybody with an account, unless the host decides otherwise | A friends list: everybody here knows somebody already |
| 030 | Members call players who are online into their lobby, calls and presence are only in memory | Storing them: they are over after ten minutes anyway |
| 031 | Calls also reach players without an open page, through the push services of their browsers | An app in the stores: a lot more work for the same message |
| 032 | Games may submit rounds while the session goes on, and each counts like a session | A button "Again" in the lobby: players would still leave the game after every round |
| 033 | Developers may let the account of the hub read their private image | Credentials of each developer: could read all their packages, and the hub would have to keep them |
| 034 | Tests do not run again on `main` if the pull request has passed with exactly the same code | A merge queue: only exists for repositories of organizations |
| 035 | Games may let players join a running session, and learn about them when they enter | Letting everybody into every game: existing games refuse players they do not know |
| 036 | Nothing is visible without a login, except for the forms for an invitation and a new password | Hiding the catalog only in the frontend: everything could still be loaded |
| 037 | Whoever joins another lobby leaves one that everybody else has left without being asked | Leaving as soon as the page is closed: reloading or a short interruption would throw players out |
| 038 | Sessions of a game take turns with the same few addresses | An address per session: browsers ask for the microphone in every session and forget the settings of the game |
| 039 | Players walk around in a 3D arcade and send where they walk to, not where they are | Places over the WebSocket: a second path for commands, which ADR 006 rejected |
| 043 | Players are friends once both have agreed, and see who of them is online, playing or offline | Following without asking: somebody could watch others without them knowing |

## 2. Overview

```mermaid
flowchart LR
    B[Browser]
    subgraph Cluster[K3s cluster]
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
            G1[Game instance A]
            G2[Game instance B]
        end
        API[Kubernetes API]
    end
    B -->|hub.example.com| T
    B -->|auth.example.com| T
    B -->|sample-game.play.example.com| T
    T --> H
    T --> K
    T --> G1
    T --> G2
    H --> P
    K --> KP
    H --> K
    H -->|Pods, Services, Ingress| API
    G1 -->|Game API, port 8081| H
    G2 -->|Game API, port 8081| H
```

| Address | Purpose |
|---|---|
| `hub.example.com` | Frontend, REST API and WebSocket |
| `auth.example.com` | Keycloak, shared by all projects, realm `gamehub`. Only the pages for players, the administration needs an SSH tunnel |
| `<game>.play.example.com` | A game. Sessions of the same game that run at the same time have a number: `<game>--2` (ADR 038) |

`example.com` is a placeholder, all addresses are configurable. `*.play.example.com` needs a wildcard DNS record and a wildcard certificate. cert-manager issues it through DNS-01. It is Traefik's default certificate, so games never get access to the private key. Whoever opens the hub without HTTPS is sent to the encrypted address.

### Versions

| Component | Choice |
|---|---|
| Java | 21 |
| Spring Boot | 4.2.x, free updates until 2027-12-31. 4.0 reaches end of support on 2026-12-31 |
| Spring Modulith | 2.2.x |
| Fabric8 Kubernetes Client | 8.0.x |
| Build | Maven (backend), npm (frontend) |

Since version 8, Fabric8 uses Jackson 3, just like Spring Boot 4. A test verifies that both work with the same Jackson version. Exact patch versions are in `backend/pom.xml` and `frontend/package-lock.json`.

## 3. Modules

```mermaid
flowchart TD
    lobby --> registry
    lobby --> session
    lobby --> user
    registry --> user
    session --> registry
    session --> user
    session --> orchestrator
    session -. Events .-> lobby
    statistics --> session
    statistics --> registry
    statistics --> user
```

| Module | Responsibility | Knows nothing about |
|---|---|---|
| `user` | Profile, invitations, accounts and their roles, link to Keycloak, friends | Games, lobbies |
| `registry` | Games, versions, manifest validation, digest resolution, approval | Running sessions |
| `lobby` | Lobbies, members, ready status, host permissions, who is online, arcade, real-time view | Kubernetes |
| `session` | Session lifecycle, one-time codes, Game API, results, reconciler | Kubernetes details |
| `orchestrator` | Starting, stopping and listing instances | Players, lobbies, database |
| `statistics` | Leaderboards, achievements, volts, shop and looks | Internals of all other modules |

Two deviations from the briefing:

- **`session` is new.** The orchestrator should remain pure infrastructure. The session workflow and the Game Contract need a place of their own.
- **The Developer Portal is not a backend module.** It is a user interface on top of `registry` and later `session`, protected by roles.

Rules:

- A module only uses the public API of another module, never its entities, repositories or tables.
- Feedback against the direction of dependencies goes through events. Events that must not be lost are stored by Spring Modulith's Event Publication Registry.
- `AccountDeleted`, `SessionReady` and `SessionEnded` do not need it. Their listeners run within the transaction that causes them, so both sides change together or not at all.
- Each module has its own PostgreSQL schema. References across module boundaries are IDs without foreign keys.
- A test verifies the module boundaries on every build.

## 4. Repository Structure

```text
gamehub/
├── ARCHITECTURE.md
├── PLAN.md
├── CLAUDE.md
├── compose.yaml                  PostgreSQL, Keycloak, Traefik for local development
├── local/                        Keycloak realm with test users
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
│       └── platform/             Security, error format, configuration
├── frontend/
│   └── src/
│       ├── api/                  Calls to the hub, types generated from OpenAPI
│       ├── features/             catalog, lobby, profile, admin, developer
│       ├── i18n/                 German and English, each feature has its own texts
│       ├── login/                Who is logged in, protected pages, changes with the CSRF token
│       └── ui/                   Shared building blocks
├── contracts/
│   ├── game-manifest/v1.schema.json
│   ├── game-api/v1.openapi.yaml
│   ├── GAME_CONTRACT.md          Guide for game developers
│   ├── validation/               Reads the contract, used by the tests and the mock hub
│   ├── test/                     Checks the schema, OpenAPI and all examples
│   └── mock-hub/                 Simulated hub for development and testing
└── docs/adr/

gamehub-quiz-battle/              Separate repository, no code from the hub

gitops/                           Separate repository for the whole cluster
```

The quiz integrates the contract only through the published document and the mock hub. If it needs code from the hub repository, the contract is incomplete.

### 4.1 Central GitOps Repository

```text
gitops/
├── bootstrap/                    Entry point for Argo CD
├── projects/                     One file per project: namespace, limits, network rule, AppProject, Application
│                                 gamehub-games.yaml: the rules for game instances, without an Application
├── components/                   Shared by several projects: a database with nightly backups
├── template/                     To copy for a new project
├── infrastructure/               cert-manager, Sealed Secrets, Traefik, Keycloak
└── apps/
    ├── gamehub/
    │   └── hub/                  Deployment, NetworkPolicies. The database comes from components/
    └── <another-project>/
```

| Namespace | Contents |
|---|---|
| `argocd`, `cert-manager`, `sealed-secrets` | Shared infrastructure |
| `keycloak` | Keycloak with its own database |
| `gamehub` | Hub and its database |
| `gamehub-games` | Short-lived game instances only |
| `<project>` | At least one per additional project |

- Namespaces alone only provide organizational separation. Each project therefore also gets a `ResourceQuota`, a NetworkPolicy that blocks everything by default, and an `AppProject`.
- An `AppProject` only allows the project's own namespaces and no cluster-wide resources. Namespaces, quotas and other cluster-wide resources are managed exclusively by the infrastructure.
- An additional project needs a folder under `apps/` and an entry under `projects/`. Existing projects do not change.
- Anything Argo CD already manages is recorded and adopted before the switch, not overwritten.

## 5. How a Session Runs

```mermaid
sequenceDiagram
    participant S as Browser
    participant H as GameHub
    participant K as Kubernetes
    participant G as Game instance
    S->>H: Host starts the game
    H->>H: Save session as STARTING with its participants
    H-->>S: 202 Accepted
    H->>K: Create Secret, Pod, Service, Ingress
    G-->>K: Health check passes
    H->>H: Session RUNNING
    H-->>S: WebSocket, session ready
    S->>H: Request one-time code
    H-->>S: Address with the code in the fragment
    S->>G: Redirect
    G->>H: Redeem code
    H-->>G: Player ID and display name
    loop every 15 seconds
        G->>H: Heartbeat
    end
    G->>H: Submit result
    H-->>S: Lobby shows the result
    H->>K: Clean up after 60 seconds
```

### 5.1 States

```mermaid
stateDiagram-v2
    [*] --> STARTING
    STARTING --> RUNNING: Instance ready
    STARTING --> FAILED: Error or timeout
    STARTING --> ABORTED: Cancellation, or the game gives up
    RUNNING --> COMPLETED: Result received
    RUNNING --> ABORTED: Crash, timeout, cancellation, or the game gives up
    COMPLETED --> [*]
    FAILED --> [*]
    ABORTED --> [*]
```

Final states never change. Whether resources have been released is tracked separately in `resources_released_at`, so a cleanup error never alters the game result.

Reasons for ending without a result: `CAPACITY_EXHAUSTED`, `IMAGE_UNAVAILABLE`, `START_TIMEOUT`, `INSTANCE_CRASHED`, `HEARTBEAT_LOST`, `MAX_DURATION_REACHED`, `NOBODY_JOINED`, `CANCELLED_BY_HOST`, `CANCELLED_BY_ADMIN`, `ABORTED_BY_GAME`.

- **Participants** are fixed at the start: everyone who is in the lobby. Only if the manifest contains `lateJoin`, members who came later can join while the session is starting or running, up to `maxPlayers` participants including those who left. The game learns about them once they enter, and they may be missing in its result (ADR 035). Whoever leaves the lobby on their own may finish the game and also enter it again, as long as somebody is in the lobby. Whoever the host removes gets no new one-time code, and an unused one stops working. Both stay in the result.
- **Cancelling:** The current host of the lobby can cancel a session while it is starting and while it is running, even if somebody else started it. An admin sees all active sessions and can cancel each of them. A cancelled session has no result.
- **The latest end** (`deadline_at`) is fixed at the start, because games learn it before they are ready: creation, plus the limit for the start, plus the maximum duration of the version.
- **The end** opens the lobby in the same transaction. If the lobby was closed in the meantime, it stays closed, and the session still ends properly.
- **A result before `RUNNING`** can happen, because the hub notices a moment later than the game that it is ready. `ABORTED` is accepted. `COMPLETED` is answered with `503`, so that the game tries again.

### 5.2 Reconciler

A process in the `session` module compares desired and actual state every two seconds:

| Session in the database | Instance | Action |
|---|---|---|
| `STARTING` | missing or incomplete | Create the missing resources |
| `STARTING` | ready and reachable through Traefik | Set to `RUNNING` |
| `STARTING` | failed or timed out | Set to `FAILED` |
| `RUNNING` | missing, incomplete or crashed | Set to `ABORTED`, **never** restart |
| `RUNNING` | heartbeat or maximum duration exceeded, or nobody joined | Set to `ABORTED` |
| ended, grace period over | present | Delete |
| unknown | present | Delete |

- The grace period only applies to games that were running. Nobody was in an instance that never got ready, so it goes right away.
- `resources_released_at` is only set once the instance is really gone, not when the hub asks for it.
- If the orchestrator does not answer, nothing is known about the instances. Then no session ends because of a missing instance, but the time limits still apply.
- The orchestrator never waits for an instance, for example while an image is loading. Otherwise one session would delay all others.

Idempotency:

- **Start:** A unique partial index allows only one active session per lobby. A second start returns the existing one. Another one makes sure that no two instances share an address.
- **Create:** Resource names are derived from the session ID (`gs-<uuid without hyphens>`). "Already exists" counts as success.
- **Delete:** "Not found" counts as success.

Behavior when the hub is down:

- Running games continue and retry their heartbeat and result.
- The heartbeat deadline counts from the last heartbeat or the hub start, whichever is later. The hub start is the moment from which games can reach it. Otherwise every hub deployment would abort all sessions. The time for the first player to join also counts from there, and a game that reached its latest end in the meantime gets as long as a heartbeat may take to deliver its result.
- `activeDeadlineSeconds` terminates pods even if the hub never comes back.

### 5.3 Time Limits

| Limit | Initial value |
|---|---|
| Start until ready, including image download | 180 s |
| Validity of the one-time code | 60 s |
| Heartbeat interval / deadline | 15 s / 60 s |
| Nobody joins | 5 min |
| Grace period for showing the result | 60 s |
| Instance token after the end of the session | 5 min |
| Maximum duration | Value from the manifest, at most 240 min |

The limits are configuration under `gamehub.session` and `gamehub.reconciler`.

## 6. Game Contract v1

A game is **one container** that serves its frontend and backend on one port. The JSON schema and the OpenAPI file in `contracts/` are authoritative.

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

The only required addition to the example in the briefing is `contractVersion`. Optionally, `achievements` lists what players can achieve in this game (ADR 028). The description and preview image are not part of the manifest, so text corrections need neither a new version nor a new approval.

### 6.2 Environment Variables

| Variable | Contents |
|---|---|
| `PORT` | Port from the manifest |
| `GAMEHUB_API_URL` | Base address of the Game API including the version |
| `GAMEHUB_INSTANCE_TOKEN` | Access to the Game API, for this session only |
| `GAMEHUB_SESSION_ID` | Session ID |
| `GAMEHUB_PUBLIC_URL` | Public address of this instance, for origin checks |
| `GAMEHUB_RETURN_URL` | Lobby address for the way back |

### 6.3 Game API

All calls go from the game backend to the hub, with `Authorization: Bearer <GAMEHUB_INSTANCE_TOKEN>`. The token determines the session, so a game cannot address any other session.

| Call | Purpose |
|---|---|
| `GET /game-api/v1/session` | Session, participants and latest end time |
| `POST /game-api/v1/tickets/redeem` | Exchange a one-time code for a player identity |
| `POST /game-api/v1/heartbeat` | Sign of life, the response contains `CONTINUE` or `SHUTDOWN` |
| `PUT /game-api/v1/rounds/{round}` | Optional: result of a round, after which the session goes on (ADR 032) |
| `PUT /game-api/v1/result` | End of game and result in one call |

End of game and result are deliberately **one** call. This rules out a state of "ended, but the result is missing".

Response to `GET /session`:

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

Request to `PUT /result`:

```json
{
  "outcome": "COMPLETED",
  "players": [
    { "playerId": "p_8Kx2", "placement": 1, "score": 1200 },
    { "playerId": "p_Qz71", "placement": 2, "score": 950 }
  ]
}
```

- For `COMPLETED`, every participant must appear exactly once. `placement` alone decides who won, ties are allowed. `score` is an optional whole number and only displayed.
- `finished: false` optionally marks participants who left early or never joined.
- `achievements` optionally lists IDs from the manifest for each player. The hub ignores IDs it does not know and counts each one once.
- Players normally stay in the game for several rounds. A game may submit each of them on its own, and every round counts like a session, whatever happens afterwards. Such games, and games without any results, end with `ENDED`, which contains nothing else.
- For `ABORTED`, `players` is omitted and `reason` is required, a short text for the players.
- Settings, teams and rules belong to the game, the hub does not know them (ADR 015).
- Sending the same result again returns `200`, a different one returns `409`.
- `playerId` is only valid for this session. Games receive neither email addresses nor hub or Keycloak IDs.

### 6.4 Obligations of a Game

1. The hub can load the image, and it runs as non-root with a **numeric** `USER`.
2. The file system is read-only, only `/tmp` is writable.
3. The health endpoint only returns `200` once players can join.
4. The start page `/` reads `#gamehub_ticket=…`, removes it from the address bar and sends it to the game's own backend.
5. The game's backend redeems the code and then manages its own player session. Reloading must not require a new code.
6. Cookies use the `__Host-` prefix, WebSockets check the `Origin` header.
7. Send a heartbeat every 15 seconds. If the hub fails, keep playing and retry with a delay, for at least five minutes in the case of the result.
8. No internet access from the backend, no persistent storage.
9. Ignore unknown JSON fields.

### 6.5 Versioning

New optional fields and endpoints are allowed within v1. Anything that could break an existing game leads to v2 under its own path. The hub offers the old and new version side by side and gives each instance the address that matches its `contractVersion`.

### 6.6 Mock Hub

The mock hub simulates the Game API for game developers. It reads the schema and the OpenAPI file from `contracts/`, so it cannot deviate from them unnoticed.

- **Development:** a page with test players, outages and everything the game reports. The mock hub only waits for calls and never ends a session on its own.
- **Check:** starts the finished image with the restrictions from 6.4 and reports violations. For this it needs access to Docker (ADR 016). A script of the game plays the session, because only the game knows its rules. Anything the script leaves out is marked as not checked and only fails in strict mode.

CI publishes it publicly as `ghcr.io/jbroich/gamehub-mock-hub`. The tag is the major version of the contract. The hub does not require a check for submission.

## 7. Registering and Approving a Game

```mermaid
stateDiagram-v2
    [*] --> SUBMITTED: Manifest valid, digest resolved
    SUBMITTED --> APPROVED: Admin approves
    SUBMITTED --> REJECTED: Admin rejects
    APPROVED --> RETIRED: Version withdrawn
    REJECTED --> [*]
    RETIRED --> [*]
```

1. A developer submits a manifest.
2. The hub checks the schema, the resource limits and whether the registry is allowed. It reports all errors at once. Only then does it ask the registry whether it may load the image and whether the image supports `linux/amd64` and `linux/arm64`.
3. The hub resolves the tag to a digest **at submission** and stores it immutably. The admin approves exactly this digest. Moving the tag later has no effect, except with automatic updates.
4. After approval, the version becomes active. New sessions use it immediately, running ones stay on their version. The version approved last is always the active one.
5. The developer or an admin can withdraw an approved version. If it was active, the version approved before it takes over, provided that its image still exists. If the registry does not answer, it takes over anyway. Without another version, the game leaves the catalog.
6. A disabled game starts no new sessions, running ones end normally.
7. The catalog names the developer with their current display name.
8. Developers change the description and the preview image at any time without approval. The name is part of the manifest and needs one.
9. An admin can turn on **automatic updates** for a game of a developer they trust (ADR 023). Before each session, the hub then looks for a newer image behind the tag of the active version. It becomes a version of its own that counts as approved, for example `1.0.0+46b97402a900`. New submissions of this game are approved right away, except for a private image from another package than the active version. An image that cannot be used leaves the previous version in place, and one that was withdrawn does not come back.
10. If a developer deletes their account, the game stays, but no longer belongs to anyone and no longer names a developer. Without the role `DEVELOPER`, a developer keeps the game, but cannot change it.

Limits per game: one CPU core and 512 MiB of memory. Limits, platforms and registries are configuration under `gamehub.registry`.

The list of allowed registries (initially `ghcr.io`, `docker.io`, `quay.io`) is configuration. It also prevents anyone from using the image reference to make the hub call internal addresses.

**Private images** (ADR 033): The hub asks a registry without a login first. Only if the image seems to be missing does it ask again with its own login, which is optional configuration under `gamehub.registry.logins`. Each version remembers whether it needed the login, and only the instances of those versions use it. So public images do not depend on it. If the registry refuses the login itself, the developer is not blamed for it: the answer is `IMAGE_REGISTRY_UNAVAILABLE`, and the log names the reason.

**Residual risk:** An image whose tag was moved can usually still be downloaded by its digest, but some registries remove images without a tag after a while. If a developer deletes their image, the start fails with `IMAGE_UNAVAILABLE`. A copy in our own registry could solve this later.

## 8. Security

### 8.1 Browser

Hub and games share a parent domain. `SameSite` cookies therefore do not distinguish between them, and a game can set cookies for `example.com`. Countermeasures in the hub:

- Session cookie `__Host-GAMEHUB` with `Secure`, `HttpOnly`, `SameSite=Lax`. A game can neither read nor overwrite it.
- The CSRF token lives in the **server session** and is delivered through the API. The common approach with a CSRF cookie would be vulnerable here because a sibling subdomain can set cookies.
- The hub only accepts write requests and WebSocket connections from its own origin.
- No CORS access for game addresses.
- Content Security Policy with `frame-ancestors 'none'`.

**Residual risk:** A malicious game could plant interfering cookies for Keycloak and thereby prevent logins. This is acceptable with trusted developers. Before the platform is opened to untrusted code, games must move to a domain of their own. That is only a configuration change.

The same risk affects all other projects under the same main domain. If more are added there, the games should also get their own domain.

### 8.2 Credentials

| Credential | Holder | Validity | Protection |
|---|---|---|---|
| Keycloak tokens | Hub backend only | 1 minute, renewed on use | Never leave the server |
| Session cookie | Browser | Until logout or 7 days without use | `__Host-`, `HttpOnly` |
| Invitation code | Whoever has the link | 7 days, single use | 256 bits of randomness, stored only as a hash |
| One-time code | Browser, then game | 60 s, single use | 256 bits of randomness, stored only as a hash, bound to session and player |
| Instance token | Game backend | Until 5 minutes after the end of the session | Derived from the session ID and a server key using HMAC |

- Whoever forgot their password gets a link from an admin, who never learns the new password. It works once and for one day, a new link replaces it, and the hub only stores the hash of its code. Using it ends all logins of the account, because somebody else may have known the old password.
- The one-time code and the codes of invitations and new passwords are in the URL fragment. Browsers do not send it to servers, so it does not end up in access logs or referrers.
- Whoever uses an invitation or a link for a new password has no login. These four calls therefore need no CSRF token, but still have to come from the pages of the hub.
- Two clients in Keycloak: the one for the login has no permissions, the other one may only manage the users of the realm (ADR 022).
- Redeeming is a single atomic `UPDATE`. Two simultaneous attempts cannot both succeed.
- Only the latest one-time code of a player works. All codes of a session are deleted when it ends. Whatever is wrong with a code, the answer is always the same.
- The derived instance token makes the start repeatable without storing plaintext tokens in the database. It consists of the session ID and the signature, so the hub knows which session it means without searching for it.
- The instance token outlives the session, because a game only learns from its next heartbeat that the session was cancelled, and it repeats its result if the answer got lost. The contract asks games to do that for at least five minutes, also across a restart of the hub. After that, nobody needs the token anymore.
- The key for the instance tokens is configuration (`gamehub.session.instance-token-key`) without a default. Whoever changes it locks out all running games.
- The Game API has its own port on the same web server. Which rules apply depends on the port that the connection arrived at, never on a header. Neither port answers the calls of the other one.

### 8.3 Kubernetes

| Area | Implementation |
|---|---|
| Namespaces | `gamehub` for the hub, `gamehub-games` for instances only. Overview of all namespaces: section 4.1 |
| RBAC | `Role` in `gamehub-games` only: create, read and delete Pods, Services, Ingresses and Secrets, nothing else. No `ClusterRole` |
| Pod security | The namespace enforces the `restricted` profile |
| Container | Non-root, all capabilities dropped, `seccompProfile: RuntimeDefault`, read-only file system |
| ServiceAccount | Dedicated account without permissions, `automountServiceAccountToken: false` |
| Private images | Only pods with a private image name the pull secret `game-images` (`gamehub.kubernetes.image-pull-secret-name`). It comes from `gitops`. If a registry refuses a login, Kubernetes does not try without it, so an expired one must not concern other games |
| Resources | Limits per pod from the manifest. A `LimitRange` allows at most one CPU core and 512 MiB per game. A `ResourceQuota` allows 2 GiB for all games, no open ports on the server and no permanent storage |
| Incoming traffic | From Traefik only |
| Outgoing traffic | Only DNS and port 8081 of the hub. No internet, no database, no Kubernetes API |
| Game API | Separate port 8081, not reachable through Traefik |
| Start | The game only starts once the network rules take effect. An init container checks this, see ADR 021 |

Cleanup: an instance's Secret is created first and is the `ownerReference` of the Pod, Service and Ingress. When it is deleted, Kubernetes removes the rest first and the Secret last. So the instance is gone once the Secret is.

The namespace and its rules are the file `projects/gamehub-games.yaml` in the `gitops` repository. `scripts/test-games.sh` there proves them in a K3s of its own for every pull request.

Argo CD manages the namespace and its rules, not the instances. Instances carry only our own labels (`gamehub.dev/…`) and never `app.kubernetes.io/instance`, so that Argo CD does not treat them as its own resources.

### 8.4 Roles

`PLAYER` (default), `DEVELOPER` (submit own games), `ADMIN` (invite, approve, disable, abort sessions). An invitation says which role the new account gets, and admins get `DEVELOPER` as well. The hub needs no further rights in Keycloak for that. Admins see all accounts and change these roles in the hub, but never their own, so that there is always an admin left. The roles themselves are stored in Keycloak only. Changes there take effect within a minute, also for players who are logged in (ADR 018). In addition, each module checks whether access to the specific object is allowed.

## 9. Data Model

All times are in UTC, primary keys are UUIDs.

**`user_account.app_user`**
`id`, `keycloak_subject` (unique), `display_name`, `language` (`DE`, `EN`, empty until chosen), `created_at`
Nothing else about a person, in particular no email address (ADR 017).

**`user_account.invitation`**
`id`, `code_hash` (unique), `role` (`PLAYER`, `DEVELOPER`, `ADMIN`), `created_at`, `expires_at`, `max_uses` (1, or more for a group), `use_count` (also counts accounts that Keycloak is creating right now)
Deleted once it was used or has expired, so nobody can see later who was invited (ADR 022, ADR 024).

**`user_account.password_reset`**
`keycloak_subject`, `code_hash` (unique), `expires_at`, `claimed_at` (set while Keycloak changes the password)
Deleted once it was used, or at the next reset after it expired.

**`user_account.friendship`**
`id`, `requester_id`, `addressee_id`, `requested_at`, `accepted_at` (empty as long as it is only a request), `declined_at` (the addressee does not want to see the request anymore)
Unique: the pair of players, no matter who asked (ADR 043). Goes together with either account.

**`registry.game`**
`id`, `slug` (unique, matches `id` in the manifest), `description`, `owner_user_id` (empty once the account was deleted), `status` (`ACTIVE`, `DISABLED`), `automatic_updates`, `update_problem` (why the latest image is not used, otherwise empty), `active_version_id`, `last_active_version_id` (stays when the game loses its last version, so that lobbies can still describe it), `created_at`

**`registry.version_achievement`**
`version_id`, `position`, `achievement_id`, `name`, `description`: what the manifest of this version lists
Unique: (`version_id`, `achievement_id`)

**`registry.game_version`**
`id`, `game_id`, `version`, `name`, `contract_version`, `image_reference`, `image_digest`, `private_image` (whether loading it takes the login of the hub), `min_players`, `max_players`, `port`, `health_endpoint`, `cpu_millis`, `memory_mib`, `max_duration_minutes`, `late_join`, `status`, `submitted_by`, `submitted_at`, `reviewed_by`, `reviewed_at`, `review_note`
Unique: (`game_id`, `version`)

**`registry.game_image`**
`game_id`, `content_type`, `data`, `updated_at`. Preview image, at most 1 MB. Object storage is not worth it for the MVP.

**`lobby.lobby`**
`id`, `game_id`, `host_user_id` (empty once the lobby is closed), `invite_code` (unique), `visibility` (`PUBLIC` or `PRIVATE`, ADR 029), `status` (`OPEN`, `IN_GAME`, `CLOSED`), `revision`, `created_at`, `last_activity_at`

**`lobby.lobby_member`**
`user_id` (primary key, so one lobby per player), `lobby_id`, `ready`, `joined_at`

**`lobby.removed_player`**
`lobby_id`, `user_id`. Players whom the host removed and who cannot come back. Whoever deletes their profile and logs in again is a new player for the hub and could come back, because nothing about them is kept.

**`lobby.invisible_player`**
`user_id` of everybody who does not want to be seen online. Who is online and who calls whom is only in memory (ADR 030).

**`lobby.push_subscription`**
`id`, `user_id`, `endpoint` (unique), `public_key`, `auth_secret`, `created_at`: a browser that receives calls without an open page (ADR 031). Whoever knows an endpoint could send something there, so it never appears in a log.

**`lobby.push_key`**
`public_key`, `private_key`: exactly one row, created by the hub itself. With it, the hub proves to push services who it is.

A closed lobby keeps neither members nor removed players. Together with leaving, this is how all references disappear when an account is deleted.

**`session.game_session`**
`id`, `lobby_id`, `game_id`, `game_version_id`, `address_name` (its part of the public address), `status`, `end_reason`, `abort_reason` (text of the game for the players), `created_at`, `started_at`, `last_heartbeat_at`, `deadline_at`, `ended_at`, `resources_released_at`
Unique: `lobby_id`, where `status` is `STARTING` or `RUNNING`, and `address_name`, where `resources_released_at` is empty

**`session.session_participant`**
`session_id`, `player_id` (random, new for every session), `user_id` and `display_name` (as it was at the start, both empty once the account was deleted), `host`, `access_revoked`, `joined_late` (after the start), `joined_at`, `placement`, `score`, `finished`, `achievements` (IDs as the game reported them)
Unique: (`session_id`, `player_id`), (`session_id`, `user_id`)

**`session.session_round`**
`id`, `session_id`, `number` (given by the game), `ended_at`
Unique: (`session_id`, `number`)

**`session.round_result`**
`round_id`, `player_id`, `placement`, `score`, `finished`, `achievements`: only of those who played the round. Who that was is only in `session_participant`.

**`session.join_ticket`**
`token_hash`, `session_id`, `player_id`, `expires_at`, `used_at`
Refers to the participant and not to the user, so that nothing in it is about a person.

**`statistics.hidden_player`**
`user_id` of everybody who does not want to be in the leaderboards. Leaderboards, achievements and volts are calculated from the results above and not stored (ADR 025, ADR 026).

**`statistics.wardrobe`**
`user_id`, `picture`, `frame`, `name_color`, `title`, `background`: what a player wears, all empty at the beginning. A purchase locks this row (ADR 027).

The optional profile card shows only the chosen fields. `share_look` defaults to false and `favorite_game` to null. The normal lobby and rankings continue to show equipped cosmetics.

**`statistics.featured_achievement`**
`user_id`, `achievement`. Only explicitly selected earned achievements. Deleted with the wardrobe.

**`statistics.purchase`**
`user_id`, `item`, `price` (at that time)
Unique: (`user_id`, `item`). Goes together with the wardrobe when the account is deleted.

There are also technical tables for Spring Session and Spring Modulith.

## 10. Hub API

Base path `/api/v1`, authentication through the session cookie. The OpenAPI description `backend/openapi.json` is generated from the code, and the TypeScript types are generated from it. Tests notice if one of them is outdated.

The login starts at `/oauth2/authorization/keycloak`, optionally with `?language=de` or `en`, and ends on the start page. With `returnTo`, it ends on the page of a game or in the lobby of an invitation link (`/join/<code>`) instead. Other addresses are ignored, so that no link leads to a fake page.

Fields without a value are left out of answers. The OpenAPI description lists them as not required.

The user interface is available in German and English. It translates errors by their `code`, except for the details about a manifest, which refer to English field names. Games choose their language themselves.

| Call | Purpose | Access |
|---|---|---|
| `GET /me` | Own profile, roles, CSRF token | logged in |
| `PATCH /me` | Change display name and language | logged in |
| `DELETE /me` | Delete the profile and end all logins | logged in |
| `POST /logout` | Log out of the hub and of Keycloak | logged in |
| `GET /me/sessions` (later) | Own game history | logged in |
| `GET /leaderboard?period=MONTH\|ALL&gameSlug=` | Points, wins and sessions of all players, for one game or all | logged in |
| `GET /me/achievements` | Own achievements with their progress, and the volts earned so far | logged in |
| `GET /me/rewards/{sessionId}` | What a finished session brought | whoever took part |
| `GET /me/shop` | All items, what belongs to the player, and the volts that are left | logged in |
| `PUT /me/shop/items/{item}` | Buy an item, costs nothing if the player has it already | logged in |
| `GET, PUT /me/showcase` | Read or replace the fields shared on the player card | logged in |
| `GET /players/{userId}/showcase` | Read the shared fields only | logged in |
| `GET, PUT /me/look` | What the player wears. PUT optionally buys missing items in the same transaction with `buyMissing=true` | logged in |
| `GET /looks?userIds=` | How other players look | logged in |
| `GET, PUT /leaderboard/me` | Whether others see this player there | logged in |
| `POST /password-resets/check` | Whose password a link is for | whoever has the code |
| `POST /password-resets/redeem` | Choose a new password with a link | whoever has the code |
| `POST /invitations/check` | Whether an invitation can still be used | public |
| `POST /invitations/redeem` | Create an account with an invitation | whoever has the code |
| `GET /games`, `GET /games/{slug}` | Catalog and details | logged in |
| `GET /games/{slug}/image` | Preview image | logged in, before the approval owner and admin |
| `POST /lobbies` | Create a public lobby unless the host selects `privateLobby` | logged in |
| `POST /lobbies/join` | Join with an invite code | logged in |
| `GET /lobbies` | Public lobbies in which somebody is there, without invite codes | logged in |
| `POST /lobbies/{id}/join` | Join a public lobby, or one that a member called the player into | logged in |
| `GET /me/lobby` | The lobby the player is in | logged in |
| `GET /lobbies/{id}` | View a lobby | member |
| `PUT /lobbies/{id}/members/me/ready` | Set ready status | member |
| `DELETE /lobbies/{id}/members/me` | Leave | member |
| `DELETE /lobbies/{id}/members/{userId}` | Remove a player for good | host |
| `PUT /lobbies/{id}/host` | Hand over the host role | host |
| `PUT /lobbies/{id}/game` | Choose another game | host |
| `PUT /lobbies/{id}/visibility` | Make the lobby public or private | host |
| `GET /lobbies/{id}/callable-players` | Who is online or receives messages, and could be called into this lobby | member |
| `PUT /lobbies/{id}/calls/{userId}` | Call a player who is online into the lobby | member |
| `GET /me/news` | Who calls the player into a lobby right now, their friends with who is online, and open requests | logged in |
| `GET /players?displayName=` | Other players with exactly this name, no matter the case | logged in |
| `PUT /me/friends/{userId}` | Ask somebody to be friends, or agree if they have asked | logged in |
| `DELETE /me/friends/{userId}` | End a friendship, take back a request or decline one | logged in |
| `DELETE /me/calls/{lobbyId}` | Decline a call | logged in |
| `GET /me/push-subscriptions/settings` | Key with which a browser recognizes messages of the hub | logged in |
| `PUT /me/push-subscriptions` | Receive calls in this browser without an open page | logged in |
| `POST /me/push-subscriptions/removal` | Stop that | logged in |
| `GET, PUT /me/online-visibility` | Whether others see that the player is online | logged in |
| `GET /arcade` | Who is in the arcade and where, and who is online elsewhere | logged in |
| `PUT /arcade/visitors/me/walk` | Walk from the current place straight to another one | whoever has the arcade open |
| `POST /arcade/visitors/me/gestures` | Jump, wave, dance or laugh | whoever has the arcade open |
| `POST /lobbies/{id}/start` | Start a session, returns `202` with its ID and status | host |
| `POST /lobbies/{id}/join-game` | Take part in the active session after its start, if the game allows it | member |
| `POST /sessions/{id}/ticket` | Get the address of the game with a one-time code | participant |
| `POST /sessions/{id}/cancel` | Cancel a session | current host, admin |
| `GET /developer/games` | Own games with all versions | developer |
| `POST /developer/games` | Create a game | developer |
| `PATCH /developer/games/{slug}` | Change the description | owner |
| `PUT /developer/games/{slug}/image` | Change the preview image | owner |
| `POST /developer/games/{slug}/versions` | Submit a manifest | owner |
| `POST /developer/games/{slug}/versions/{version}/withdraw` | Withdraw an approved version | owner |
| `GET /admin/games` | All games, also disabled ones | admin |
| `GET /admin/sessions` | Active sessions with their players | admin |
| `GET /admin/versions?status=SUBMITTED` | Pending approvals | admin |
| `PUT /admin/games/{slug}/automatic-updates` | Turn automatic updates on or off | admin |
| `POST /admin/versions/{id}/approve` | Approve | admin |
| `POST /admin/versions/{id}/reject` | Reject with a reason | admin |
| `POST /admin/versions/{id}/withdraw` | Withdraw an approved version | admin |
| `PUT /admin/games/{slug}/status` | Enable or disable | admin |
| `GET /admin/accounts` | All accounts with username, display name and role | admin |
| `PUT /admin/accounts/{username}/role` | Change the role of somebody else | admin |
| `POST /admin/accounts/{username}/password-reset` | Create a link for a new password | admin |
| `GET /admin/invitations` | Invitations that can still be used | admin |
| `POST /admin/invitations` | Create an invitation, the only answer with its code | admin |
| `DELETE /admin/invitations/{id}` | Revoke | admin |

**Real time:** `GET /ws/lobbies/{id}` sends the complete lobby state, in the same form as `GET /lobbies/{id}`, right after connecting and after every change. That includes changes from outside: a new display name, another active version, a disabled game. After a lost connection, reconnecting is enough. A connection lasts one minute at most, then the page connects again and thereby checks the login (ADR 020). Besides that, every page of a player who is logged in keeps `GET /ws/me` open. It sends the same as `GET /me/news` after every change, also when a friend comes or goes (ADR 043), and tells the hub who is online (ADR 030). Whoever is in the arcade also has `GET /ws/arcade` open, which sends the same as `GET /arcade` after every change (ADR 039). The hub closes connections with these codes:

| Code | Reason |
|---|---|
| 4000 | The login has to be checked again, connect right away |
| 4001 | The host removed the player |
| 4002 | The lobby was closed |
| 4003 | The player left the lobby, for example in another tab |

Each client fetches its one-time code itself, it is never distributed over the WebSocket.

**Errors:** `application/problem+json` according to RFC 9457 with an additional, stable `code` field:

```json
{
  "type": "https://hub.example.com/problems/lobby-not-ready",
  "title": "Lobby is not ready to start",
  "status": 409,
  "code": "LOBBY_NOT_READY",
  "detail": "2 of 4 players are not ready."
}
```

If several fields are wrong, `errors` lists all of them, each with `field` and `message`.

**Lobby rules:**

- A game can only start when everyone is ready and the number of players fits the active version.
- New members join ready and can opt out. Members set their own ready status, nobody can do it for others. The host always counts as ready.
- A player is in at most one lobby. Creating or joining another one is refused with `ALREADY_IN_LOBBY`, unless the request contains `leaveCurrentLobby`. It is not refused if nobody else is there, no game is running and the player did not get into it only a moment ago, because then the player has nothing to lose and has often forgotten the lobby (ADR 037). Then leaving and joining succeed together or not at all.
- The active version of the game decides about the size of the lobby. If a new version allows fewer players, nobody is thrown out, but nobody else can join.
- Whoever closes the page or loses the connection stays a member. The others see it after about 5 seconds, or after 15 if the network disappears without ending the connection.
- Players can join while a game is running. They wait for the next session, or join the running one if the game allows it (ADR 035).
- If the host leaves the lobby, the longest-standing member takes over. If nobody is left, the lobby is closed for good, and a running session ends as if the host had cancelled it. Otherwise it could go on for hours without anybody who may cancel it.
- The host can remove members, who can then never join this lobby again, hand over their role and choose another game. Another game resets the ready status of everyone. It is refused while a game is running, or if the lobby has too many members for it.
- If the game is disabled or its last version withdrawn, the lobby stays. It reports the game as not `playable` until the host chooses another one.
- When the game is ready, everyone who has the lobby open counts down before requesting a ticket and entering it in the same tab. Whoever opens the lobby while the game is running came back from it, so they return with a button. Members who joined after the start wait for the next session or get a button to join, after which they count down like everyone else.
- After a session, the lobby is open again and the ready status is reset. It shows the result of its last session until the next one starts. Results are kept for good.
- Starting again while the game is starting or running returns the same session.
- A lobby without any change for 2 hours is closed, but never while a game is running.
- Invite codes have eight characters and avoid letters that are easily confused. After 10 wrong ones within a minute, a player has to wait. Correct ones do not count.
- Whoever is not a member gets the same answer as for a lobby that does not exist.

The limits are configuration under `gamehub.lobby`, `gamehub.arcade`, `gamehub.session` and `gamehub.game-api`.

**Locks:** Every change of a lobby or a session locks its row first. Whoever needs several locks takes them in this order, so that no two requests wait for each other:

1. Players in the order of their IDs: one to join a lobby or a running game, to delete the account or to be removed by the host, and all members to start a game
2. Sessions in the order of their IDs
3. Lobbies in the order of their IDs

While a player is locked, no session starts with them. That is why the active session of a lobby can be found and locked before the lobby itself: a player who is being removed or who deletes their account cannot get into another one in between. If somebody joins between locking the members and locking the lobby, the start begins again.

## 11. Orchestrator Interface

```java
public interface GameInstanceOrchestrator {
    void ensureStarted(InstanceSpec spec);
    void ensureStopped(SessionId sessionId);
    List<InstanceSnapshot> listInstances();
}
```

| | Kubernetes | Docker (local) |
|---|---|---|
| Technology | Fabric8 | Docker Engine API through docker-java |
| Routing | Ingress | Container labels for Traefik |
| Address | `https://<game>.play.example.com` | `http://<game>.play.localhost:8088` |
| Route to the hub | Service, port 8081 | `host.docker.internal:8081` |
| Tests | K3s in Testcontainers | Docker in CI |

`listInstances` reports each instance as incomplete, starting, ready, ended or without an available image. Ready means that players can reach it under its public address. `ensureStarted` refuses with `CAPACITY_EXHAUSTED` or `IMAGE_UNAVAILABLE` if trying again would not help.

The address is configuration with a placeholder for the name (`gamehub.session.instance-address`). The name is the ID of the game, with a number if that address is taken. It belongs to a session from its start until its instance is gone, and later sessions of the game use it again (ADR 038).

Both adapters pass the same test suite, which knows nothing about either of them (`OrchestratorTest`).

The Kubernetes adapter is switched on with `gamehub.kubernetes.enabled` and only knows the namespace for games:

- A quota that is exhausted refuses the pod at once, which becomes `CAPACITY_EXHAUSTED`. An image that does not exist, that the hub may not load or that runs as root becomes `IMAGE_UNAVAILABLE`. After any other failed download, Kubernetes tries again until `START_TIMEOUT`.
- Kubernetes itself does not ask a game whether it is healthy, because one slow answer would cut off its players. The hub asks under the public address until the first good answer.
- A pod requests its full memory, but only a tenth of its CPU limit, because games are idle most of the time.
- `/tmp` is kept in memory and counts towards the memory limit, so a game cannot fill the disk.

The Docker adapter is only switched on in the profile `local` (`gamehub.docker.enabled`). Whoever controls Docker controls the whole machine, so the hub in the cluster never gets this access. It gives instances the same restrictions as the cluster, with two exceptions:

- They have access to the internet and to each other.
- They do not end on their own if the hub never comes back. The next hub that starts removes them.

It only touches containers that carry its own name in the label `gamehub.dev/hub`. It also only starts what was submitted and approved. Unpublished images run with the mock hub.

## 12. Operations

- **Repository:** Public, so that developers of games can read the contract and the guide. A ruleset protects `main`: changes only come in through pull requests with green checks. `gitops` stays private.
- **Delivery:** After a merge to `main` and only if all checks are green for exactly this code, in the pull request or on `main` (ADR 034), GitHub Actions publishes the image to GHCR and writes its digest to the `gitops` repository. Argo CD rolls it out. An older version never replaces a newer one. The CI key can only write to `gitops`. Because it could affect the whole cluster this way, it is stored in a GitHub environment that only `main` may use. Pull requests build and start the image as well, but have neither the key nor write access to GHCR.
- **Login for private images:** An account at GitHub that belongs to the hub alone, with a classic token that has only the scope `read:packages`. The token is in two Sealed Secrets, one for the hub and one for the instances. Whoever renews it has to change both. If it expires, only games with a private image are affected.
- **Interruption:** Because of `Recreate`, the hub is briefly unreachable during a deployment. Sessions continue, and logins survive because Spring Session stores them in PostgreSQL.
- **Backup:** Every night, restic encrypts a `pg_dump` of each database and uploads it to Cloudflare R2. Backups stay for 30 days, which is also how long a deleted account stays in them. Every Sunday, a job restores the latest one next to the running database and compares both. A job in the cluster looks every five minutes for problems and reports them to a channel in Discord: something does not run, a backup failed or did not start, a certificate or the disk needs attention.
- **Observability:** Structured logs in the cluster (`logging.structured.format.console`) with `sessionId`, metrics through Actuator: start duration, active sessions, errors by reason.
- **Privacy:** Players choose a username and a password when they use an invitation, nothing else. An admin helps with forgotten passwords by passing on a link. The hub stores the Keycloak ID, the display name and the creation date. Keycloak also stores the IP address of a login while it lasts. Players delete their account themselves: first the profile in the hub, then the login in Keycloak. When an account is deleted, its participations are anonymized and the results of the other players are kept.

### 12.1 Running on a VPS

Platform and games share one server. If it fails, all running sessions end. This is accepted for the MVP.

The VPS has 4 vCPUs (x86_64), 8 GB of RAM and 125 GB of disk space. It also runs other small projects.

**Memory requirements**, measured on the VPS in work package 6.2, with everything running but without a game:

| Component | RAM |
|---|---|
| Operating system, K3s, Traefik, Argo CD, other projects | 3.5 GB |
| cert-manager | 0.1 GB |
| Keycloak | 0.7 GB, at most 1.25 GB |
| Hub | 0.5 GB, at most 0.75 GB |
| PostgreSQL, two databases | 0.1 GB, at most 0.5 GB |
| **Total without games** | **4.9 GB** |

This leaves 2.9 GB: 2 GB for games, which is at most eight sessions of 256 MB each, and a reserve of 0.9 GB. The platform alone may still grow by about 1.2 GB. So with eight sessions and a platform at its limit, memory runs out and games end early. A bigger server or a smaller quota helps if that ever happens.

- **Platform priority:** Keycloak, the databases and the hub get the `PriorityClass` `platform` and never use more memory than they have reserved. So games go first if the server runs out of it. The quota limits what games may use in total.
- **Firewall:** Only ports 80 and 443 are public. SSH with keys only. The Kubernetes API (6443) and Argo CD are only reachable through a VPN, an SSH tunnel or fixed IP addresses.
- **Disk space:** Kubernetes removes old game images automatically. The job from above reports low disk space before PostgreSQL is affected.
- **Backup:** The provider's snapshots do not replace the `pg_dump` outside the server. The Sealed Secrets key is also backed up externally, otherwise the secrets can no longer be read after a rebuild.

## 13. Technical Risks

| Risk | Impact | Response |
|---|---|---|
| The wildcard certificate needs a DNS provider with an API | Games not reachable over HTTPS | Works with Cloudflare, tried in 0.3 |
| The hub cannot reach Keycloak or game addresses inside the cluster through their public address | Login or reachability check fails | Works on the VPS, tried in 0.3 |
| In K3s, NetworkPolicies only take effect shortly after the pod starts | About 0.1 seconds without blocking | Games wait for the rules, see ADR 021. The database and hub also protect themselves with their own rules |
| The first image download takes too long | `START_TIMEOUT` on the first start | 180 s limit, later preloading on approval |
| The image does not match the CPU architecture of the nodes | Start fails | Check the platform at submission |
| The VPS fails or is too small | Platform and all sessions affected | Quota, platform priority, rehearsed restore |
| Cluster at capacity | No start possible | Quota, clear `CAPACITY_EXHAUSTED` message |
| A game reports false results | Distorted leaderboards | Accepted in the MVP, developers are trusted |
| The contract turns out to be impractical | Expensive changes | The quiz and a second game use it before v1 is frozen |

## 14. Open Questions

These points do not block approval. They are needed for the work package shown.

| Question | Needed for |
|---|---|
| GitHub account or organization and repository names, including `gitops` | 0.1 |
