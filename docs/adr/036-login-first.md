# ADR 036: Nothing Is Visible Without a Login

Status: Accepted · 2026-12-30

## Context

Accounts only exist by invitation (ADR 022), but the start page, the catalog and the preview images were visible to everybody who found the address, search engines included. The hub is for a circle of friends. Its owner does not want to answer to strangers for the content of games that others develop.

## Decision

- **Whoever opens any page without a login gets to the login page of Keycloak right away**, without a click and without seeing anything of the hub before. Afterwards they are on the page they wanted, if it is a game, an invite link or a call.
- **The hub enforces it, not the page:** the catalog and the images now need a login as well.
- Only two pages remain without a login: the one for an invitation and the one for a new password. They show their form and nothing else of the hub, and are of no use without a code.
- After a failed login, or if Keycloak did not confirm a logout, a short message with a button appears instead. Going to Keycloak on its own could otherwise come back forever or log the player in again.
- `X-Robots-Tag: noindex` tells search engines not to list any page.

## Alternatives

- A redirect by the server for every page: the frontend already knows the language and the page to return to, and the requests for its files deliberately do not ask Keycloak.
- A password in front of the whole server: a second login for everybody, and it would block the calls of Keycloak and of games.
- Only hiding the catalog in the frontend: whoever knows the address could still load everything.

## Consequences

- Nobody can look around before they have an account. An invitation has to say what the hub is.
- The files of the frontend stay public, such as scripts, backgrounds and robots. They contain no games and no players, and they are in this public repository anyway.
- The address of a running game is still reachable without a login, but nobody gets into it without a one-time code.
