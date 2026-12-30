# Game Contract v1

This guide is for developers who want to bring a multiplayer browser game to the GameHub. You can use any language and framework. The contract consists of HTTP calls and a few rules for the container, there is no SDK to install.

Authoritative are the [manifest schema](game-manifest/v1.schema.json) and the [Game API](game-api/v1.openapi.yaml). If this guide contradicts them, they win.

## Who Does What

| GameHub | Your game |
|---|---|
| Login, catalog, lobby, invitations | Everything from the first screen of the game |
| Decides who takes part, and who is the host | Rules, settings, teams, rounds, scoring |
| Starts one instance per session and removes it | Decides when to start, how long to wait and when it is over |
| Shows results in the lobby and counts them for the leaderboards | Reports results, if it has any |

The hub knows nothing about your settings. If the host should choose the number of rounds, show the choice to the player with `host: true`.

## How a Session Runs

1. The host starts the game in the lobby. The hub starts your container for exactly this session.
2. Your health endpoint returns `200`. The hub now lets the players in.
3. Each player's browser opens your start page with a one-time code. Your backend redeems it and learns who the player is.
4. The game runs. Your backend sends a heartbeat every 15 seconds.
5. The players stay in your game as long as they like. After a round, lead them back to a waiting room of your own, where they can start the next one. If you want, [submit each round](#stay-in-the-game).
6. Once everybody has left, your backend ends the session. The players find themselves in the lobby of the hub.
7. The hub removes the instance. Nothing in it is kept.

## Stay in the Game

People meet to play for a whole evening, not for a single round. So this is how a game should work, unless one session is naturally one long game: **after a round, the players return to a waiting room of your game and start the next round there**, as often as they like. Nobody has to go back to the lobby of the hub in between. The hub does not notice any of this, so you need no call for it.

Whether you report results is up to you:

| Your game | What it submits |
|---|---|
| Has no winners, or does not want to report them | Nothing until everybody has left, then `ENDED` |
| Has a result after each round | Each round with `PUT /rounds/<number>`, and `ENDED` after everybody has left |
| Has one result at the very end | [`COMPLETED`](#7-send-heartbeats-submit-the-result-and-survive-an-outage-of-the-hub) with all participants |

Only what you report counts for leaderboards, achievements and volts.

Submit a round as soon as it is over. The session goes on:

```http
PUT /game-api/v1/rounds/1 HTTP/1.1
Host: hub:8081
Authorization: Bearer <GAMEHUB_INSTANCE_TOKEN>
Content-Type: application/json

{
  "players": [
    { "playerId": "p_8Kx2", "placement": 1, "score": 1200 },
    { "playerId": "p_Qz71", "placement": 2, "score": 950 }
  ]
}

HTTP/1.1 200 OK
```

- The number in the address counts the rounds of this session, starting with 1. Sending the same round again is harmless, so retry like with the result.
- `players` contains whoever played this round, with the same fields as in [the result](#7-send-heartbeats-submit-the-result-and-survive-an-outage-of-the-hub). Leave out everybody who had left before it began.
- **Each round counts like a session of its own.** It stays, even if the host ends the game later or your game crashes. If you only report at the very end, a crash costs the whole evening.

Once everybody has been gone for a minute or two, end the session. There is nothing to repeat:

```http
PUT /game-api/v1/result HTTP/1.1
Host: hub:8081
Authorization: Bearer <GAMEHUB_INSTANCE_TOKEN>
Content-Type: application/json

{ "outcome": "ENDED" }

HTTP/1.1 200 OK
```

Things to keep in mind:

- Show a link to `GAMEHUB_RETURN_URL` in your waiting room, so that players can get out.
- Set `maxSessionDurationMinutes` to a whole evening, up to 240 minutes. The session ends then at the latest, together with the round that is running. `endsAt` tells you when.
- Whoever joins the lobby of the hub in the meantime takes part in the next session, unless your game lets [players join later](#let-players-join-later).
- If you submit `COMPLETED` at the end, it counts as one more round.

## Let Players Join Later

This is optional. Without it, only those who were in the lobby at the start can enter your game. If others can still join while it is running, say so in the manifest:

```jsonc
"lateJoin": true
```

Whoever comes into the lobby after the start then gets a button to join the game. They arrive like everybody else, with a one-time code. What is different for your game:

- **Redeeming a code may return a `playerId` you do not know yet.** Add this player instead of refusing them. There is no other message about it, and `host` is always `false`.
- `GET /session` lists them as soon as they have redeemed their first code.
- You decide what happens then. If a round is running, they can watch and play from the next one on.
- There are never more than `maxPlayers` participants, including those who have left.
- In a `COMPLETED` result, players who joined later may be missing. So nothing goes wrong if somebody enters while you are submitting it. Whoever is missing gets no result.

## Manifest

The manifest describes one version of your game. You submit it to the hub, and an admin approves it.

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
  "maxSessionDurationMinutes": 240
}
```

- All fields shown here are required, unknown fields are rejected. Optional are only [`achievements`](#achievements) and [`lateJoin`](#let-players-join-later).
- `id` never changes. Every submission needs a new `version`.
- `image` contains the registry and a tag. Allowed are `ghcr.io`, `docker.io` and `quay.io`. The hub remembers the exact image behind the tag at submission. If you push a new image under the same tag, nothing changes until you submit a new version, unless an admin has turned on [automatic updates](#automatic-updates) for your game.
- Use a new tag for every version and do not delete old images. If a version has to be withdrawn, the one before it takes over, but only if its image still exists.
- `cpu` is given in thousandths of a core, `memory` in mebibytes. Both are hard limits. A game may currently use at most `1000m` and `512Mi`.
- A session that exceeds `maxSessionDurationMinutes` is aborted without a result. The maximum is 240.

### Achievements

This is optional. Without it, your game works exactly as before, and players still get the achievements of the hub, for example for their first win.

If your game has achievements of its own, list up to 10 of them in the manifest:

```jsonc
"achievements": [
  {
    "id": "all-correct",
    "name": "Know-it-all",
    "description": "Answer every question of a game correctly"
  },
  {
    "id": "photo-finish",
    "name": "Photo finish",
    "description": "Win by less than 10 points"
  }
]
```

Then add the IDs to the players in [the result](#7-send-heartbeats-submit-the-result-and-survive-an-outage-of-the-hub). There is no additional call, and nothing to remember:

- Report what a player achieved in this session. Whether they already had it does not matter, the hub counts each achievement once.
- Players see them after the session and on their page with achievements. Each one brings 50 volts, the currency for decoration in the hub.
- Like everything in the statistics of the hub, they only count if at least two players opened the game.
- The hub ignores IDs that are not in your manifest, so a typo never costs the players their result. The mock hub reports them.
- Keep the ID if you only change the text. Players keep what they achieved, even if you remove it later. At most 10 per player and game bring volts, also across versions.

### Automatic Updates

An admin who trusts you can turn on automatic updates for your game. Your page in the hub tells you whether they are on. Then you do not need an approval anymore:

- Push a new image under **the same tag** as in your manifest, for example `latest`. The next session uses it, sessions that are already running keep their image.
- The hub has to be able to load the new image, and it has to support both platforms, like every other one. Otherwise the game continues with the previous image, and your page in the hub tells you why.
- If something in the manifest changes, such as the number of players, the tag or the achievements, submit a new version. It applies right away, unless it switches to a [private image](#private-images) from another package.
- If an image turns out to be broken, withdraw its version. The one before it takes over, until you push the next image.

## Environment Variables

Your container receives everything else at startup:

| Variable | Contents |
|---|---|
| `PORT` | Port from the manifest |
| `GAMEHUB_API_URL` | Base address of the Game API including the version, for example `http://hub:8081/game-api/v1` |
| `GAMEHUB_INSTANCE_TOKEN` | Access to the Game API, for this session only |
| `GAMEHUB_SESSION_ID` | Session ID |
| `GAMEHUB_PUBLIC_URL` | Public address of this instance, for origin checks |
| `GAMEHUB_RETURN_URL` | Lobby address for the way back |

The instance token is a secret. It never belongs in the browser or in logs.

## Obligations

### 1. The hub can load the image, and it runs as non-root with a numeric user

The image is public, or you let the hub read it as described [below](#private-images). A user *name* is not enough, because the cluster can only recognize a number as non-root.

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY . .
USER 1000
CMD ["node", "server.js"]
```

Build the image for `linux/amd64` and `linux/arm64`. The hub refuses images that support only one of them:

```sh
docker buildx build --platform linux/amd64,linux/arm64 --tag ghcr.io/developer/quiz-battle:1.0.0 --push .
```

#### Private Images

This is optional and only possible at `ghcr.io`. If you do not want to publish what is in your image, let the account of the hub read it:

1. Ask an admin for the name of the account.
2. On GitHub, open the settings of your package and invite the account under "Manage access" with the role **Read**. If the package takes over the access of its repository, turn that off first.
3. Submit your manifest as usual.

You never give the hub a password or a token. An admin approves every version that uses a private package for the first time, also with [automatic updates](#automatic-updates). If you make a public package private later, submit a new version, because the hub remembers how to load each one.

### 2. The file system is read-only, only `/tmp` is writable

Try it with the same restrictions the hub uses:

```sh
docker run --rm --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges \
  --env PORT=8080 --publish 8080:8080 ghcr.io/developer/quiz-battle:1.0.0
```

### 3. The health endpoint only returns `200` once players can join

Until then, return `503`. Answer quickly and without calling the hub, otherwise an outage of the hub would make your game look broken.

```http
GET /health HTTP/1.1
Host: localhost:8080

HTTP/1.1 200 OK
```

The hub waits at most 180 seconds from the start, including the image download.

If you need the participants before that, load them at startup:

```http
GET /game-api/v1/session HTTP/1.1
Host: hub:8081
Authorization: Bearer <GAMEHUB_INSTANCE_TOKEN>

HTTP/1.1 200 OK
Content-Type: application/json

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

- `players` contains everyone who was in the lobby at the start. It never changes, unless your game lets [players join later](#let-players-join-later). Some of them may never open the game. How long you wait for them is up to you.
- Players may also simply close your game. The hub does not notice that, so end the session yourself once everybody has been gone for a minute or two. Otherwise it keeps a place on the server until `maxSessionDurationMinutes` is over. If the game never really began, submit `ABORTED`, otherwise the result or `ENDED`.
- If nobody at all redeems a code within 5 minutes, the hub aborts the session.
- Display names come from players. Escape them like any other user input.

### 4. The start page takes the one-time code out of the address bar

Players arrive at `<GAMEHUB_PUBLIC_URL>/#gamehub_ticket=<code>`. The part after `#` never reaches a server on its own, so your page has to read it, remove it from the address bar and send it to your own backend:

```js
const ticket = new URLSearchParams(location.hash.slice(1)).get("gamehub_ticket");
history.replaceState(null, "", location.pathname);

if (ticket) {
  await fetch("/join", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ticket }),
  });
}
```

The path `/join` is only an example, the endpoints of your own backend are up to you. Do not log the code or store it in the browser.

### 5. The backend redeems the code and manages its own player session

A code is valid for 60 seconds and works exactly once. Redeem it immediately:

```http
POST /game-api/v1/tickets/redeem HTTP/1.1
Host: hub:8081
Authorization: Bearer <GAMEHUB_INSTANCE_TOKEN>
Content-Type: application/json

{ "ticket": "kq3VbTn0Zy5sXo8RfLw1CmHd7Ue2PaGj9Ii4NtBxQzE" }

HTTP/1.1 200 OK
Content-Type: application/json

{ "playerId": "p_8Kx2", "displayName": "Mia", "host": true }
```

If the code is not valid, send the player back to `GAMEHUB_RETURN_URL`. The lobby gives them a new one.

```http
POST /game-api/v1/tickets/redeem HTTP/1.1
Host: hub:8081
Authorization: Bearer <GAMEHUB_INSTANCE_TOKEN>
Content-Type: application/json

{ "ticket": "already-used" }

HTTP/1.1 422 Unprocessable Content
Content-Type: application/problem+json

{
  "type": "about:blank",
  "title": "One-time code is not valid",
  "status": 422,
  "code": "TICKET_INVALID"
}
```

After that, remember the player with your own cookie. Reloading the page must work without a new code. If the same `playerId` arrives with another code, for example from a second device, it is the same player.

### 6. Cookies use the `__Host-` prefix, WebSockets check the origin

All games and the hub share a parent domain. The prefix prevents another game from overwriting your cookie. Set it in the response of your own join endpoint:

```http
POST /join HTTP/1.1
Host: gs-6f1c0b0e3b0a4a539f3f0d6a4f2f7a11.play.example.com
Origin: https://gs-6f1c0b0e3b0a4a539f3f0d6a4f2f7a11.play.example.com
Content-Type: application/json

{ "ticket": "kq3VbTn0Zy5sXo8RfLw1CmHd7Ue2PaGj9Ii4NtBxQzE" }

HTTP/1.1 204 No Content
Set-Cookie: __Host-player=<random value>; Path=/; Secure; HttpOnly; SameSite=Lax
```

For WebSockets, browsers send the cookie even if another game opens the connection, because all games belong to the same site. Only accept the upgrade if `Origin` equals the origin of `GAMEHUB_PUBLIC_URL`, otherwise answer `403`:

```http
GET /ws HTTP/1.1
Host: gs-6f1c0b0e3b0a4a539f3f0d6a4f2f7a11.play.example.com
Upgrade: websocket
Connection: Upgrade
Origin: https://another-game.play.example.com
Cookie: __Host-player=<random value>

HTTP/1.1 403 Forbidden
```

### 7. Send heartbeats, submit the result, and survive an outage of the hub

**Heartbeat:** every 15 seconds, starting as soon as your backend runs. If the hub receives none for 60 seconds, it aborts the session.

```http
POST /game-api/v1/heartbeat HTTP/1.1
Host: hub:8081
Authorization: Bearer <GAMEHUB_INSTANCE_TOKEN>

HTTP/1.1 200 OK
Content-Type: application/json

{ "action": "CONTINUE" }
```

`SHUTDOWN` means that the session has ended, for example because the host cancelled it. Stop the game and link the players to `GAMEHUB_RETURN_URL`. The instance is removed shortly afterwards.

**Result:** submit it once when the game is over for good. This also ends the session. If players can go on after a round, read [Stay in the Game](#stay-in-the-game) first.

```http
PUT /game-api/v1/result HTTP/1.1
Host: hub:8081
Authorization: Bearer <GAMEHUB_INSTANCE_TOKEN>
Content-Type: application/json

{
  "outcome": "COMPLETED",
  "players": [
    { "playerId": "p_8Kx2", "placement": 1, "score": 1200, "achievements": ["all-correct"] },
    { "playerId": "p_Qz71", "placement": 2, "finished": false }
  ]
}

HTTP/1.1 200 OK
```

- Every participant appears exactly once, including those who left or never joined. Only players who [joined later](#let-players-join-later) may be missing.
- `placement` alone decides who won, 1 is the best. You assign it by your own rules, including for players who left.
- Ties are allowed. Members of a team get the same placement. If everyone wins or loses together, everyone gets the same one.
- `score` is an optional whole number and is only displayed. Lower can be better in your game.
- `finished: false` is optional and marks players who left early or never joined.
- `achievements` is optional and lists IDs of [your achievements](#achievements).

If there is nothing to rank, for example because too few players joined, submit `ABORTED` with a short reason for the players:

```http
PUT /game-api/v1/result HTTP/1.1
Host: hub:8081
Authorization: Bearer <GAMEHUB_INSTANCE_TOKEN>
Content-Type: application/json

{ "outcome": "ABORTED", "reason": "Not enough players joined" }

HTTP/1.1 200 OK
```

After the result, the instance stays available for about 60 seconds. Use the time to show the final screen with a link to `GAMEHUB_RETURN_URL`.

**Outage:** the hub may be unreachable for a short time, for example during an update. Keep playing and retry:

```text
PUT /result  → connection refused   wait 1 s
PUT /result  → 503                  wait 2 s
PUT /result  → 503                  wait 4 s, then 8 s, 16 s, 30 s, 30 s, …
PUT /result  → 200                  done
```

| Answer | What to do |
|---|---|
| No connection, timeout, `429` or `5xx` | Retry with a growing delay. Keep trying to deliver the result for at least five minutes |
| `200` after a retry | Done. Sending the same result twice is harmless |
| Any other `4xx` | Do not retry, the request itself is the problem. The `code` field says why |

| `code` | Status | Meaning |
|---|---|---|
| `REQUEST_INVALID` | 400 | The body does not match the schema |
| `TOKEN_INVALID` | 401 | The instance token is missing or wrong |
| `RESULT_CONFLICT` | 409 | A different result is already stored, for the session or for this round |
| `SESSION_ENDED` | 409 | The session ended before this call |
| `TICKET_INVALID` | 422 | The one-time code is unknown, expired or already used |
| `RESULT_INVALID` | 422 | The players do not match the participants of the session |

### 8. No internet access from the backend, no persistent storage

Your backend only reaches the Game API. Put questions, images and other data into the image and keep the game state in memory. You can test this in a network without internet access:

```sh
docker network create --internal no-internet
docker run --rm --detach --name game --network no-internet --env PORT=8080 ghcr.io/developer/quiz-battle:1.0.0
docker exec game wget -qO- http://127.0.0.1:8080/health
docker rm --force game && docker network rm no-internet
```

An instance is never restarted. If it crashes, the session is aborted.

### 9. Ignore unknown JSON fields

Within v1, the hub may add optional fields to its responses. Your game must keep working, for example with this answer:

```http
POST /game-api/v1/heartbeat HTTP/1.1
Host: hub:8081
Authorization: Bearer <GAMEHUB_INSTANCE_TOKEN>

HTTP/1.1 200 OK
Content-Type: application/json

{ "action": "CONTINUE", "someFutureField": 42 }
```

In the other direction the hub is strict: unknown fields in your requests are rejected with `400`, so that you notice typos right away.

## Build and Test Without the GameHub

The mock hub takes the place of the GameHub on your machine. You need Docker, your manifest, and nothing else from us.

### While You Develop

```sh
docker run --rm --publish 8081:8081 --volume ./manifest.json:/manifest.json:ro \
  ghcr.io/jbroich/gamehub-mock-hub:1
```

It prints the environment variables for your game. Start the game with them in any way you like, then open `http://localhost:8081`. There you can:

- join as a test player, the first one is the host
- join late as one more player, if your manifest allows it
- simulate an outage of the hub, either without a connection or with `503`
- cancel the session as the host would
- see heartbeats, the result and violations of the contract

The mock hub never ends a session on its own, so you can pause your game in a debugger. The access data is always the same. After "New session", restart your game. If the game itself runs in a container, replace `localhost` in `GAMEHUB_API_URL` with an address that leads to your machine, with Docker Desktop `host.docker.internal`.

`--players 4` sets the number of test players. `--game-url http://localhost:5173` helps if the browser reaches your game at another address than `http://localhost:<port>`.

### Check Your Image

The check starts your finished image with the same restrictions as the hub and reports every violation:

```sh
docker build --tag my-game .
docker run --rm --user root --volume /var/run/docker.sock:/var/run/docker.sock \
  --volume ./manifest.json:/manifest.json:ro --publish 8080:8080 --publish 8081:8081 \
  ghcr.io/jbroich/gamehub-mock-hub:1 check --image my-game
```

```text
✓ Non-root user   User 1000
✓ Health check    Ready after 2.8 s
✓ One-time codes  2 of 2 players joined
✗ Heartbeat       No heartbeat for 40 s, expected one every 15 s
– Result          Not checked
```

Open `http://localhost:8081` and play one session to check the one-time codes and the result, too. If nobody opens the page or a player link, the check ends after about a minute. If you stop it before the result, it does not count as passed. When your game submits its result or its first round, the check refuses the first two attempts, so your game has to try again.

The check has to control Docker to start your image. This gives it full access to your machine, so it needs the two additional options `--user root` and `--volume /var/run/docker.sock:…`. Development does not need them.

### In Your Pipeline

Every test player has a fixed link that always leads into the game with a new one-time code: `http://localhost:8081/play/1`, `/play/2` and so on. With `lateJoin`, the next number after those of the test players belongs to somebody who joins late. A script of yours, for example with Playwright, can open these links and play. For GitHub Actions:

```yaml
- run: docker build --tag my-game .
- run: >
    docker run --detach --name check --user root
    --volume /var/run/docker.sock:/var/run/docker.sock
    --volume ./manifest.json:/manifest.json:ro
    --publish 8080:8080 --publish 8081:8081
    ghcr.io/jbroich/gamehub-mock-hub:1 check --image my-game
- run: curl --silent --output /dev/null --retry 10 --retry-delay 1 --retry-all-errors http://localhost:8081 || true
- run: npx playwright test
- if: always()
  run: |
    curl --silent --output /dev/null --request POST http://localhost:8081/finish || true
    exit_code=$(docker wait check)
    docker logs check
    exit "$exit_code"
```

`/finish` tells the check that your script is done. It then waits for outstanding heartbeats, codes and results. The check also ends on its own, for example if your game crashes or submits a wrong result. The last step shows the report in every case and fails if there is a violation. How far your script goes is up to you:

| Your script | Checked |
|---|---|
| None, leave out `--detach` and the last three steps | Non-root user, health check, heartbeat |
| Opens the player links | One-time codes as well |
| Plays until the game is over | Result as well |

Anything that was not checked is marked with `–` and does not fail the check. With `--strict` after `check`, it does. All options are listed by `ghcr.io/jbroich/gamehub-mock-hub:1 --help`.

A successful check does not replace the approval by an admin.

## Time Limits

These are the current values. They can change, so do not build your game around them.

| Limit | Value |
|---|---|
| Start until the health endpoint returns `200` | 180 s |
| Validity of a one-time code | 60 s |
| Heartbeat interval / abort without heartbeat | 15 s / 60 s |
| Nobody joins | 5 min |
| Time to show the result | 60 s |
| Whole session | `maxSessionDurationMinutes`, at most 240 min |

## Versioning

Within v1, there are only optional additions. Anything that could break an existing game becomes v2 with its own address. The hub offers both side by side, and `contractVersion` in your manifest decides which one your game gets.
