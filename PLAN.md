# GameHub: Implementation Plan

Status: **Approved on 2026-12-25** · Architecture: [ARCHITECTURE.md](ARCHITECTURE.md) · Rules: [CLAUDE.md](CLAUDE.md)

## Approach

- **Risks first:** Certificates, network rules and the Game Contract are settled before anything is built on them.
- **Contract before hub:** The quiz is built against a simulated hub. This shows early on whether the contract can be used on its own.
- **Local first, then cluster:** The complete flow runs with Docker first.
- Each work package is one pull request, has verifiable acceptance criteria and leaves `main` in a working state.

Size: **S** small, **M** medium, **L** large. L packages may be split if needed.

## Milestones

| Milestone | After phase | Visible result                                              |
| --------- | ----------- | ----------------------------------------------------------- |
| M1        | 1           | The quiz is playable against the simulated hub              |
| M2        | 4           | The complete flow runs locally, from login to result        |
| M3        | 5           | Sessions run isolated in the cluster and are cleaned up     |
| M4        | 6           | The MVP is accepted, a second game ran without a hub change |

## Phase 0: Foundation

### 0.1 Project skeleton (M)

Backend, frontend, CI and ADRs 001 to 012.

- [x] One command builds and tests the backend, another one the frontend
- [x] The module test demonstrably fails on forbidden access
- [x] Fabric8 and Spring Boot run together, proven by a JSON test
- [x] GitHub Actions checks every pull request

### 0.2 Local environment (S), after 0.1

Docker Compose with PostgreSQL, Keycloak including an imported realm, and Traefik.

- [ ] `docker compose up` is all it takes on a fresh machine, including Windows with Docker Desktop
- [x] Test users for player, developer and admin exist and are only valid locally

### 0.3 Cluster feasibility (M), independent

Throwaway prototype for the biggest infrastructure risks. **Needs:** domain, DNS provider, VPS details.

- [x] A test pod is reachable at `https://test.play.<domain>` with a valid wildcard certificate
- [x] The pod runs under the `restricted` profile
- [x] It reaches port 8081 of a test hub, but neither the internet nor PostgreSQL nor the Kubernetes API
- [x] The delay between pod start and the block taking effect has been measured
- [x] A pod in the cluster reaches the public addresses of Keycloak and games
- [x] Actual memory usage has been measured and the quota for games derived from it
- [x] Only ports 80 and 443 and secured SSH are reachable from outside
- [x] Results are recorded in an ADR, deviations in ARCHITECTURE.md

The results are in ADR 021. cert-manager, the certificate and the firewall were set up by hand and stay in use. 0.4 takes over cert-manager and the certificate.

### 0.4 Central GitOps repository (M), after 0.3

`gitops` repository with entry point, `AppProject` rules, cert-manager and Sealed Secrets.

- [x] Existing Argo CD applications keep running unchanged
- [x] cert-manager, wildcard certificate and Sealed Secrets come from the repository
- [x] A test project is deployed just by adding a folder and a project entry
- [x] Argo CD refuses when a project tries to deploy to another project's namespace
- [x] The README describes how to add new projects

There were no Argo CD applications before, and the other pages on the server run outside of Argo CD and stayed reachable. The Sealed Secrets key is backed up outside the server; the restore is rehearsed in 6.1.

## Phase 1: Game Contract and Quiz

### 1.1 Contract v1 (M), after 0.1

Manifest schema, OpenAPI file and developer guide.

- [x] CI validates the schema, OpenAPI and all examples
- [x] The guide covers every obligation with an example that uses only HTTP, without an SDK

### 1.2 Mock hub (M), after 1.1

Container that simulates the Game API and issues one-time codes for test players.

- [x] A game can be developed without the GameHub
- [x] Check mode reports violations for health check, redeeming, heartbeat, result and non-root operation
- [x] Hub outages can be simulated

### 1.3 Quiz Battle (L), after 1.2

Separate repository [`gamehub-quiz-battle`](https://github.com/jbroich/gamehub-quiz-battle), TypeScript, questions written by us. Its README contains the rules.

- [x] Two to eight players answer questions at the same time and see a ranking
- [x] Reloading returns the player to the session
- [x] A session with too few players is reported as `ABORTED`
- [x] The mock hub's check mode runs in the quiz CI and is green
- [x] The image is public on GHCR, for amd64 and arm64

## Phase 2: Login and Catalog

### 2.1 Login (M), after 0.2

Login through Keycloak, session in PostgreSQL, profile, CSRF protection. No email addresses (ADR 017), players can delete their account.

- [x] Registration, login and logout work
- [x] No Keycloak token can be found in the browser
- [x] Tests reject requests from a foreign origin or without a CSRF token
- [x] Restarting the hub logs nobody out
- [x] Changed roles and disabled accounts take effect within a minute (ADR 018)
- [x] Players can delete their account in the hub and in Keycloak

### 2.2 Game Registry (L), after 1.1 and 2.1

Create games, submit a manifest, resolve the digest, approve, disable.

- [x] Invalid manifests return all errors at once
- [x] Moving a tag after submission does not change the stored digest
- [x] Registries that are not allowed and unsuitable CPU architectures are rejected
- [x] Developers cannot change other developers' games
- [x] Withdrawing a version brings back the one approved before it, if its image still exists

### 2.3 Frontend foundation and catalog (M), after 2.2

Sky theme, navigation, game overview, detail page, simple pages for submission and approval. In German and English. Designed for PC screens first, because most games are played there.

- [x] Usable from a width of 360 pixels and entirely by keyboard
- [x] Loading, empty and error states are designed
- [x] An approved game appears without restarting the hub
- [x] German and English, stored in the account

### 2.4 Invitations (M), after 2.3

Accounts only with an invitation from an admin (ADR 022). Added on 2026-12-27, because the hub will be reachable from the internet.

- [x] Nobody can register without an invitation
- [x] An invitation works for one person and for seven days, also if several people use it at the same time
- [x] A refused username or password and an outage of Keycloak do not use it up
- [x] Admins see open invitations and can revoke them, others cannot
- [x] The hub stores neither the password nor the code of an invitation

## Phase 3: Lobby

### 3.1 Lobby logic (M), after 2.2

Create, join by code, ready status, host permissions, leave.

- [x] With simultaneous joins, the last free slot is only given away once
- [x] Host handover and closing are tested
- [x] Join attempts are rate-limited

### 3.2 Real time and lobby view (M), after 2.3 and 3.1

- [x] Changes appear for all members within one second
- [x] After a lost connection, the state is correct again
- [x] Non-members and foreign origins cannot connect
- [x] An open connection notices a disabled account and an ended login within a minute (ADR 018)
- [x] Invitation by code and link, the link survives a required login
- [x] Changes that do not come from the lobby itself also appear: display names, a new version of the game, a disabled game, closing after inactivity

## Phase 4: Local Session

### 4.1 Session and Game API (L), after 1.1 and 3.1

State machine, one-time codes, instance token, heartbeat, result, separate port.

- [x] Two simultaneous start requests result in exactly one session
- [x] A one-time code works exactly once, only in time and only in the right session
- [x] An instance token has no access to other sessions or the hub API
- [x] The Game API is not reachable on the public port
- [x] The implementation demonstrably matches the OpenAPI file
- [x] Deleting an account anonymizes its participations and keeps the results of the others
- [x] The end of a session opens the lobby, resets the ready status and counts as activity, so that the lobby is not closed right after a long game
- [x] A session ends properly even if everyone has left the lobby and it is closed

### 4.2 Reconciler (M), after 4.1

Tested against a simulated orchestrator.

- [x] Every row of the table in ARCHITECTURE.md 5.2 has a test
- [x] A crash after any single step leaves no orphaned instance behind
- [x] A hub restart does not abort any running session

### 4.3 Docker adapter (M), after 0.2 and 4.2

- [x] The shared orchestrator test suite is green
- [x] Game addresses work in Chrome, Firefox and Edge

### 4.4 Start and return in the frontend (S), after 3.2, 4.3 and 1.3

- [x] Automated browser test: two players log in, play the quiz and see the result in the lobby
- [x] Every failure reason leads to an understandable message
- [x] Anyone who leaves the game can return to the running session through the lobby

## Phase 5: Kubernetes

### 5.1 Kubernetes adapter (L), after 0.3 and 4.2

- [x] The shared orchestrator test suite is green against a real K3s
- [x] After a stop, the Secret, Pod, Service and Ingress are gone
- [x] An exhausted quota results in `CAPACITY_EXHAUSTED`, a missing image in `IMAGE_UNAVAILABLE`
- [x] `RUNNING` is only set once the instance responds through Traefik

From 4.3: the adapter extends `OrchestratorTest`, which contains everything the reconciler relies on. `CAPACITY_EXHAUSTED` and the end of an instance after its maximum lifetime are only tested for Kubernetes, because Docker offers neither.

From 0.3: every instance starts with an init container that waits for the network rules, see ADR 021.

The tests run against the same K3s version as on the VPS, including its Traefik. The hub signs in there with only the permissions it will have on the server.

### 5.2 Games namespace (M), after 0.4

In the `gitops` repository: RBAC, quota, LimitRange, NetworkPolicies, pod security.

- [x] Automated tests prove every restriction in ARCHITECTURE.md 8.3
- [x] The hub cannot create or read anything outside `gamehub-games`

From 5.1: the hub needs `get`, `list`, `create` and `delete` for Pods, Services, Ingresses and Secrets, and nothing else so far. It expects a ServiceAccount `game` without permissions. Without the NetworkPolicies, no game starts.

`scripts/test-games.sh` in `gitops` proves the rules of the namespace. What the hub itself sets for each game and the waiting for the network rules are part of the tests from 5.1. That Traefik does not lead to the Game API can only be tested with the hub in 6.2.

## Phase 6: Delivery and MVP Acceptance

### 6.1 Keycloak and databases (L), after 0.4

In the `gitops` repository: shared Keycloak with the `gamehub` realm, PostgreSQL per project, backups.

- [x] The realm has the same settings as the local one, in particular no email addresses
- [x] The platform can be rebuilt from `gitops`
- [x] A second realm can be created without affecting the GameHub
- [x] No secret is stored unencrypted in Git
- [x] The database and Sealed Secrets key are backed up outside the VPS, and the restore has been rehearsed
- [x] Under memory pressure, games are terminated before the platform

Everything on the VPS comes from `gitops`, except for K3s, Argo CD and the firewall. The restore was rehearsed there from Cloudflare R2, and the copies of the encryption password and of the Sealed Secrets key outside the server were checked. Setting up an empty server was only rehearsed in parts: the tests in `gitops` restore the data into a new database, but not a whole server at once.

### 6.2 Hub delivery (M), after 5.1, 5.2 and 6.1

- [x] A merge to `main` writes the new digest to `gitops` and is rolled out without manual work
- [x] The CI key can only write to `gitops` and can only be used on `main`
- [x] A running session survives the deployment
- [x] Argo CD does not delete any game instances

Seen on the VPS with the first real delivery: the pipeline changed one line in `gitops`, Argo CD replaced the hub, the new one was ready after 18 seconds, and the round of the quiz that was running went on in the same pod.

The repository is public since 2026-12-27, and a ruleset with required checks protects `main`. The key for `gitops` is a secret of the environment `gitops`, which only `main` may use.

From 5.1: `gamehub.kubernetes.enabled` switches on the adapter for the cluster.

From 2.4: the settings `gamehub.invitation.keycloak-admin-url`, `client-id` and `client-secret` are needed. The administration of Keycloak is only reachable inside the cluster.

From 5.2: the rules expect the hub in the namespace `gamehub` with the ServiceAccount `hub` and the label `app: hub`. Port 8081 must not be reachable through Traefik, and the hub needs its own rules for incoming connections, see ADR 021.

### 6.3 Second game (S), after 6.2

A very small game in a third language, in its own repository.

- [ ] Built using only the guide and the mock hub
- [ ] Registered, approved and played without a commit or deployment in the hub
- [ ] Findings have been incorporated, after which contract v1 is frozen

### 6.4 MVP acceptance (M), after 6.3

- [x] All eleven steps below run in the cluster
- [x] Failure cases checked: pod deleted, hub restarted, heartbeat missing, quota exhausted
- [x] After ten sessions there are no orphaned resources

The project owner went through the steps on the VPS. The failure cases run in a K3s with the same manifests, see `scripts/test-failures.sh` in `gitops`, which every change there repeats. What is left of the acceptance is the feedback from 6.3.

### 6.5 Automatic updates (S), after 6.2

Friends improve their games while the group plays them. Requested by the project owner after the first evening with a second game.

- [x] An admin can turn on automatic updates for a single game
- [x] The next session then uses the latest image behind the tag, without a submission or approval
- [x] Running sessions keep their image
- [x] An image that cannot be used does not stop anybody from playing, and the developer sees why
- [x] A developer updated their game this way on the VPS

### 6.6 Ending sessions (S), after 6.2

- [x] A running session ends when the last player leaves the lobby
- [x] Admins see all running sessions and can cancel each of them

If players only close the game without leaving the lobby, the game itself decides when to give up. The guide for developers says so.

### 6.7 Roles for invitations (S), after 6.2

- [x] An admin chooses whether an invitation is for a player, a developer or an admin
- [x] The new account has this role right away
- [x] The hub needs no further rights in Keycloak for that

### 6.8 Invitations for groups (S), after 6.7

- [x] Several people can use the same link for 15 minutes, 20 at most
- [x] Such a link never creates an admin
- [x] An admin sees how many have joined and can revoke it

### 6.9 Managing roles (S), after 6.7

- [x] Admins see all accounts with their roles
- [x] Admins change the role of an account in the hub, without Keycloak
- [x] Nobody can take their own admin role away by accident

### 6.10 Forgotten passwords (S), after 6.9

- [x] An admin creates a link, with which the player chooses a new password
- [x] The admin never learns the new password
- [x] All logins of the account end, and a lock after too many wrong passwords is lifted

## Phase 7: Comparing and Collecting

Requested by the project owner after the first evenings.

### 7.1 Leaderboards (M), after 6.2

- [x] One leaderboard for all games and one for each game, for this month and all time
- [x] A point for each beaten opponent, sessions from before count as well
- [x] Only visible with an account, and everybody can hide themselves

### 7.2 Achievements of the hub (M), after 7.1

- [x] Players get achievements that work for every game, such as the first win
- [x] They see them after a session and on a page of their own, also what is still missing
- [x] Sessions and achievements bring volts, the currency for the shop
- [x] Sessions from before count as well

### 7.3 Achievements of games (M), after 7.2

An optional addition to contract v1, approved by the project owner.

- [x] A game lists its achievements in the manifest and reports them together with the result
- [x] Games without achievements need no change
- [x] Each one brings the same number of volts, once per player

### 7.4 Shop (L), after 7.2

Everything is only decoration, nobody gets an advantage in a game. Never for real money.

- [x] Players buy pictures of the robot, frames, colors for their name and titles with volts
- [x] Some things only come with an achievement
- [x] Others see them in the lobby, the leaderboards and after a session

## Phase 8: Finding Each Other

Requested by the project owner: getting together without sending a link through another app.

### 8.1 Public lobbies (M), after 7.4

- [x] The start page shows who is waiting in which game, and one click leads into the lobby
- [x] The host can make the lobby private, and everybody in it sees which of the two it is
- [x] Lobbies without anybody in them are not shown

### 8.2 Invitations within the hub (L), after 8.1

- [x] Members of a lobby see who is online and invite them with one click
- [x] The invitation appears right away on every page of the hub
- [x] Everybody can hide that they are online
- [x] Whoever declines is not asked again for ten minutes

### 8.3 Invitations on the phone (M), after 8.2

- [x] Players who turn it on get invitations without an open page, and one tap leads into the lobby
- [x] The hub can be put on the home screen like an app
- [x] Nobody is disturbed during a game, and only the browser can read the message
- [ ] It works on a real Android phone and a real iPhone

### 8.4 Several rounds in a row (M), after 8.3

An optional addition to contract v1, requested by the project owner.

- [x] A game can submit a round and go on, so that players return to its own waiting room
- [x] Every round counts like a session, whatever happens to the session afterwards
- [x] Games that do not use it need no change
- [x] A game without any results can end a session without looking aborted
- [x] The guide describes staying in the game as the normal case
- [ ] The quiz uses it

### 8.5 Private images (M), after 8.4

Requested by the project owner, see ADR 033. **Needs:** an account at GitHub for the hub, and its token in `gitops`.

- [x] A game with a private image can be submitted, approved and started, with Docker and in a real K3s
- [x] Public images do not depend on the login, not even if it has expired
- [x] The admin sees that an image is private, and a private package is never used without an approval
- [x] Versions from before keep working
- [ ] A private package at `ghcr.io` can be played on the server

### 8.6 Friends (M), after 8.2

Requested by the project owner, see ADR 043.

- [x] Players ask others to be friends, and both have to agree. Asking each other at the same time works as well
- [x] They find each other by their whole name, or on the card of a player in the lobby and the arcade
- [x] Friends see right away who of them is online, playing or offline, on a page of its own and as a number in the header of every page
- [x] Whoever hides that they are online looks offline to their friends
- [x] Requests can be accepted, declined and taken back, and friendships can be ended. Whoever is declined does not learn about it
- [x] Friends come first when a lobby calls players
- [x] Nothing is left of a deleted account

## Coverage of the MVP Steps

| Step from the briefing                | Work packages |
| ------------------------------------- | ------------- |
| 1. Register and log in                | 2.1, 6.1      |
| 2. Choose a game from the catalog     | 2.2, 2.3      |
| 3. Create a lobby                     | 3.1, 3.2      |
| 4. Join with an invite code           | 3.1, 3.2      |
| 5. Host starts the game               | 4.1, 4.4      |
| 6. Kubernetes provides an instance    | 4.2, 5.1, 5.2 |
| 7. Connect authenticated              | 4.1, 4.4      |
| 8. Play together                      | 1.3           |
| 9. Submit the result                  | 4.1           |
| 10. Remove the instance               | 4.2, 5.1      |
| 11. Another game without a hub change | 2.2, 6.3      |

## After the MVP

In the suggested order, to be broken down after acceptance:

1. Developer Portal: overview of own sessions and access to logs
2. Friends list, once not everybody knows each other anymore: done in 8.6
3. Starter repository, followed by an optional Java SDK
4. Copying images to our own registry and preloading them on the nodes
5. Multiple hub replicas
6. A more playful user interface, for example a 3D lobby or a 3D game selection: done in 9.17

## Phase 9: Arcade

### 9.1 Backgrounds (M), after 7.4

- [x] Buy and equip a single background with volts. Keep existing purchases and outfits.
- [x] The trophy requires Big Win. All eight backgrounds ship locally.
- [x] Allow bold effects on arena screens in CLAUDE.md.

### 9.2 Lobby (L), after 9.1

- [x] Show illustrated lanes with frames, names, titles and status plus a vacant invitation slot.
- [x] Preserve lobby controls and connection feedback. Verify keyboard, 360px, long names and groups from one to more than twelve.

### 9.3 Entrances and countdown (M), after 9.2

- [x] Show only the latest arrival, without blocking input. Respect reduced motion.
- [x] Count down only once the game is ready. Request the one-time code afterwards.

### 9.4 Results (M), after 9.2

- [x] Celebrate results including ties and teams, with placements, personal volts, replay and workshop actions. Never invent winners.

### 9.5 Workshop (M), after 9.2

- [x] Preview multiple items together, show missing volts and achievements, and buy the outfit together.

### 9.6 Joining (S), after 9.2

- [x] Join ready with an opt-out and support direct invitation links for signed-in players.

### 9.7 Player profiles (M), after 9.5

- [x] Let players choose whether to share their look, favourite game and selected achievements.

### 9.8 Other screens (L), after 9.2

- [x] Apply arcade typography, buttons and portraits to home, game details, rankings and achievements in both themes. Keep the rotating robot on home only.
- [x] Feature the top three in rankings. Keep administrative and account pages restrained.

### 9.9 One look for the whole hub (L), after 9.8

Replaces the first look of phase 9 with the design of the project owner: slanted shapes, condensed italic type, dark by default.

- [x] The same tabs for everybody: games, arena, leaderboard, achievements, workshop. Volts, profile, language, theme and the pages of developers and admins are in the header next to them.
- [x] The start page greets the player, shows who is waiting in their lobby and leads into a new one. The robot can be turned with a mouse, a finger or buttons and needs no 3D library anymore.
- [x] A page of its own for a new lobby: game, public or private, then open it.
- [x] The arena fits on a screen with the start button, for one to more than twelve players. Inviting, changing the game and leaving open as dialogs.
- [x] The winners get the whole stage until the player wants another game.
- [x] Leaderboard, achievements, profile, workshop, developer and admin pages and the login page share the same design. Checked with sample data from 320 to 1440 pixels.
- [x] Both Playwright flows and the login tests pass with the new design. Verified in CI.

### 9.10 Faster into a lobby (M), after 9.9

From the first feedback of players on the new design.

- [x] The greeting on the start page is a flat strip, about half as high as before, and the page for a new lobby has no banner. The games are visible without scrolling.
- [x] Three games in a row on every screen that is wider than a phone. Wide screens only showed two.
- [x] One click on a game opens a lobby, on the start page and on the page of the game. A new lobby starts with inviting others if the game needs more than one player, and everybody who is online can be invited at once.
- [x] The tab is called lobby instead of arena. Whoever is in none can join or create one there.
- [x] Both Playwright flows pass.

### 9.11 A robot for everybody (M), after 9.10

- [x] The start page shows the robot that the player wears, as a model that can be turned. All eleven robots of the workshop have one, and a new robot without a model does not compile.
- [x] The workshop shows whole robots instead of cutting them off below the eyes.

### 9.12 Joining a running game (M), after 9.11

- [x] A game can say in its manifest that players may join later. Without that, everything stays as it is.
- [x] Whoever comes into the lobby during such a game gets a button, and then enters the game like everybody else.
- [x] Never more participants than the game allows, also if two players want the last place at the same time.
- [x] A result without a late player counts, and nobody who was there from the start may be missing.
- [x] The mock hub lets a late player join, and the guide explains what a game has to do.
- [ ] A real game lets somebody join late on the server.

### 9.13 Login first (S), after 9.11

- [x] Whoever opens the hub without a login gets to the login right away and sees nothing of the hub before. Afterwards, links to a game or a lobby lead there.
- [x] Without a login, the hub gives out neither the catalog nor images. A test proves it.
- [x] Invitations and new passwords still work without a login. A failed login never leads into a loop.
- [x] Search engines are told not to list the hub.

### 9.14 Forgotten lobbies (S), after 9.11

- [x] Whoever is alone in a forgotten lobby gets into another one without a question.
- [x] As long as somebody else is there or a game is running, the hub still asks, and says which lobby it means.

### 9.15 The same address for every session (S), after 9.11

- [x] A game has the same address in every session, so that browsers ask for the microphone once per game and games keep their settings.
- [x] Sessions of the same game that run at the same time have different addresses, also if they start in the same moment.
- [x] An address is only used again once the earlier instance is gone.
- [x] Sessions that are running during the update keep their address.
- [ ] A browser does not ask again in the next session on the server.

### 9.16 The game in the lobby (S), after 9.10

- [x] The head of the lobby shows the preview image of the game, and changes it together with the game. It is not higher than before.
- [x] Name, number of players and buttons stay readable on any image, also with a long name and on a phone.
- [x] Without an image, only the color of the game is there.

### 9.17 Arcade in 3D (L), after 9.11

Requested by the project owner, so that the 3D robots get a purpose. See ADR 039 to ADR 042.

- [x] Players walk through a virtual arcade with the robot they wear, with keys, a mouse or a finger, and see each other walk. They can use the whole floor.
- [x] Whoever is online but not in the arcade is visible there as well, and recognizable as somebody who is elsewhere. Whoever hides that they are online is not.
- [x] A large monitor shows the games. In front of it, players find one out of hundreds, open a lobby or join one that is open, without any change for a new game.
- [x] Lobbies that anybody can join are portals in the hall that players walk to.
- [x] It looks like it belongs to the robots: a detailed robot city with floating islands and real shadows. Slower devices get a simpler picture.
- [x] The robots are fast and funny: they jump with a jet, also a second time in the air, wave, dance and laugh, move their arms and change their faces. Others see it.
- [x] Music plays in a loop, and can be turned off.
- [x] The start page stays as it is, and both lead to each other.
- [x] Without 3D, with a screen reader and from 360 pixels, all games, open lobbies and people can still be found.
- [ ] It runs smoothly on a real phone.

## Progress

| Phase    | Status                                                                                                                                                                                                                                                                                                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Planning | Done                                                                                                                                                                                                                                                                                                                                                                               |
| 0        | In progress: 0.1, 0.3 and 0.4 done, 0.2 done except for the test on Windows                                                                                                                                                                                                                                                                                                        |
| 1        | Done, milestone M1 reached                                                                                                                                                                                                                                                                                                                                                         |
| 2        | Done                                                                                                                                                                                                                                                                                                                                                                               |
| 3        | Done                                                                                                                                                                                                                                                                                                                                                                               |
| 4        | Done                                                                                                                                                                                                                                                                                                                                                                               |
| 5        | Done                                                                                                                                                                                                                                                                                                                                                                               |
| 6        | In progress: everything done except for 6.3                                                                                                                                                                                                                                                                                                                                        |
| 7        | Done                                                                                                                                                                                                                                                                                                                                                                               |
| 8        | In progress: everything done except for the test of 8.3 on real phones, the quiz in 8.4 and a private package on the server in 8.5                                                                                                                                                                                                                                                 |
| 9        | In progress: everything done except for a real game in 9.12, the microphone in 9.15 on the server and a real phone in 9.17. Implemented 9.1 to 9.8 in eight review branches. Verified both local Playwright flows, the frontend checks and focused backend tests. Full backend verification runs in CI because Docker Desktop could not reach the temporary test registry locally. |
