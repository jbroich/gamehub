# GameHub Development Guidelines

Binding for all changes in this repository. Architecture: `ARCHITECTURE.md`. Order and acceptance criteria: `PLAN.md`.

## The Most Important Rule

A new game must never require a change to the hub. No game name, no game ID and no special treatment of individual games in the backend, frontend, migrations or Kubernetes manifests. Example games belong only in tests and local sample data.

## Way of Working

- Work packages from `PLAN.md` that do not depend on each other, not even through another one, may be built at the same time. Each one gets its own branch `claude/<package>`, for example `claude/2.3`, and its own pull request. Do not anticipate anything from later packages.
- Read the dependencies and acceptance criteria before starting. If information from the project owner is missing, ask.
- When finished, tick off the criteria and update the progress in `PLAN.md`. Only tick off what has actually been verified.
- If the implementation deviates from `ARCHITECTURE.md`: stop, give the reason, get approval, write an ADR, update the document.
- New runtime dependencies, new infrastructure and changes to the Game Contract always need approval.
- Look up versions, do not rely on memory.

## Module Boundaries

- Modules: `user`, `registry`, `lobby`, `session`, `orchestrator`, `statistics`. Technical cross-cutting package: `platform`.
- Allowed dependencies are listed in `ARCHITECTURE.md` 3. Cycles are forbidden.
- Only what sits directly in the module package is public. Everything else goes into subpackages and is internal.
- Do not use entities, repositories or tables of other modules. No foreign keys across schemas.
- Fabric8 and Docker types only appear in their adapter package under `orchestrator`.
- `platform` contains no business logic.
- Within a module, packages follow what the module does, not technical layers. Split a package by use case once it has more than about 15 classes or clearly separate groups, like `registry` into `developer`, `review` and `catalog`. Classes stay without `public` unless another package needs them.
- Never weaken the module test to get a green build.

## Naming

Applies to all code, including tests, in Java and TypeScript.

- Name variables, parameters and fields after what they are, so that they make sense without their context: `keycloakSubject`, not `subject`. `exception`, not `e`. `newDisplayName`, not `text`.
- Do not use abbreviations or generic names such as `data`, `value`, `tmp` or `client` if there is a more precise one.
- Method names start with a verb: `getDisplayName`, `createProblem`, `findUser`. Methods that return a boolean read like a statement: `isLoginStillValid`, `hasJoined`.
- Exceptions, because a convention decides there: accessors of records, methods with `@Bean` (the name of the bean), methods that override or implement others, React components, and test methods, which are sentences.

## Backend

- Java 21, Spring Boot, Maven. Records for DTOs and values, constructor injection.
- Controllers accept requests and call a service, nothing more. Entities never appear in an API.
- Get the time from an injected `Clock`, store it in UTC.
- Configuration through typed `@ConfigurationProperties` with validation. Never hard-code time limits.
- No calls to Kubernetes, Docker or registries inside a database transaction.
- The database enforces invariants under concurrency, not a preceding query in the code.
- Start, stop, cleanup and result submission are idempotent.
- Errors as Problem Details (RFC 9457) with a stable `code`. Never expose stack traces or internal names.
- No interface with only one implementation, except at system boundaries.

## Database

- Schema changes only through Flyway. A migration on `main` is never changed again.
- Hibernate only validates the schema (`validate`).
- A deployment replaces the application but the data stays: migrations must work with existing data.

## Frontend

- React, TypeScript in strict mode, Vite. No `any`.
- API types are generated from OpenAPI and never edited by hand.
- Every view handles loading, empty, error and lost connection.
- Colors and spacing only through design tokens. Use a dark arcade palette and bold effects in the lobby, entrances, countdown, results and workshop. Respect reduced motion. Support both themes elsewhere, with restrained effects in account, people, developer and administration views.
- Usable from a width of 360 pixels, by keyboard, with contrast according to WCAG AA.
- No tokens or one-time codes in `localStorage`, `sessionStorage` or logs.

## Game Contract

- `contracts/` is authoritative. Change the contract first, then the code.
- Within v1, only optional additions. Required fields, renames and changed behavior need v2.
- Every change covers the schema or OpenAPI, `GAME_CONTRACT.md`, the mock hub and tests.
- Games only receive data they need for the session. Never email addresses, hub IDs or Keycloak IDs.

## Security

- No secrets in Git, including tests, examples and history. The repository only contains Sealed Secrets and test values that are clearly local.
- Never log one-time codes, instance tokens, cookies or Keycloak tokens.
- Every endpoint has an explicit access rule and a test for denied access. Check the role **and** ownership of the object.
- CSRF token in the server session, not in a cookie. Origin check for write access and WebSockets. No CORS for game addresses. Reasoning: `ARCHITECTURE.md` 8.1.
- In the cluster, game instances only start with an approved digest, never with a tag.
- Never loosen `securityContext`, NetworkPolicies, RBAC or quotas to make something work. Find the cause and ask instead.
- No `ClusterRole` for the hub.

## Tests

- New behavior comes with tests, a bug fix with a test that failed before.
- Unit tests for business rules and state transitions, integration tests with a real PostgreSQL through Testcontainers. No H2.
- Both orchestrator adapters pass the same test suite.
- Concurrent cases (start, join, redeem) are actually tested in parallel.
- No `Thread.sleep`. Control time through `Clock`, wait for states with a timeout.
- Do not delete, skip or weaken tests to get a green build.

## Infrastructure

- Argo CD manages the platform, the hub manages game instances. Never mix the two.
- Instances carry labels under `gamehub.dev/` and never `app.kubernetes.io/instance`.
- Kubernetes manifests live only in the `gitops` repository, never in this one.
- The GameHub only uses the namespaces `gamehub` and `gamehub-games`. Change shared infrastructure and other projects only after approval.
- Changes to the cluster only through `gitops`. No `kubectl` commands that write without explicit approval.

## Git and Documentation

- One branch and one pull request per work package. Never reuse a branch after its merge and never overwrite the history of a pushed branch, because the project owner may have it checked out. Commits follow Conventional Commits, for example `feat(lobby): hand over host when leaving`.
- The project owner is the author of every commit, also in repositories of games built for this project. Claude only appears as `Co-Authored-By`. Before the first commit, take over name and address from the merge commits: `git log -1 --merges --format='%an <%ae>' origin/main`, then set `git config author.name` and `git config author.email`. Do not rewrite existing history for this.
- ADRs go in `docs/adr/NNN-title.md` with context, decision, alternatives and consequences. Accepted ADRs are superseded, not rewritten.
- Everything in the repository is in English: code, comments, documentation, commits and pull requests.
- Comments explain why.

## Definition of Done

1. All acceptance criteria are demonstrably met.
2. Build, tests and module check are green.
3. OpenAPI, generated types and documentation match the code.
4. The flow has actually been run locally once.

## Commands

| Purpose | Command |
|---|---|
| Start the local environment | `docker compose up --wait` |
| Check the local environment | `./scripts/check-local-env.sh` |
| Fully check and build the backend | `cd backend && ./mvnw verify` |
| Format backend code | `cd backend && ./mvnw spotless:apply` |
| Start the backend | `cd backend && ./mvnw spring-boot:run` |
| Set up the frontend | `cd frontend && npm ci` |
| Fully check and build the frontend | `cd frontend && npm run check` |
| Start the frontend | `cd frontend && npm run dev` |
| Play a whole game in a real browser | `cd frontend && npm run e2e` |
| Fully check the Game Contract | `cd contracts && npm ci && npm run check` |
| Test the mock hub with real containers | `cd contracts && npm run test:container` |

On Windows, use `mvnw.cmd` instead of `./mvnw`.
