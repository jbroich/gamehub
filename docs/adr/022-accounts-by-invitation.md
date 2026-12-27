# ADR 022: Accounts by Invitation Only

Status: Accepted · 2026-12-27

## Context

The GameHub is for friends. It will be reachable from the internet, where anybody could register, start games and use up the few places on the server. Keycloak can invite people on its own, but only by email, and the GameHub does not store email addresses (ADR 017).

## Decision

Nobody can register in Keycloak. An admin creates an invitation in the hub and passes on its link. Whoever opens it chooses a username and a password, and the hub creates the account in Keycloak.

An invitation is for one person and lasts seven days. The hub only stores the hash of its code and deletes the invitation once it was used. It does not record who was invited by whom.

For this, the hub has a second client in Keycloak that may manage the users of the realm `gamehub`. The client for the login has no such permission.

## Alternatives

- An admin creates every account with a temporary password in Keycloak: needs the administration, which cannot be reached from the internet, and passwords would be passed on in chats.
- An extension for the registration page of Keycloak: the password would not pass through the hub, but the extension uses internal interfaces and would have to be adapted to new versions.
- Everybody may register, and the hub only lets invited players in: strangers would still fill the user database.
- One shared code for everybody: cannot be revoked for one person, and gets around.

## Consequences

- The password passes through the hub once when the account is created. It is never stored or logged there. Afterwards, players only enter it in Keycloak.
- Whoever takes over the hub can also change the accounts of the realm. The realm only belongs to the GameHub, and such an attacker could act as any player anyway.
- Without the hub or without Keycloak there are no new accounts. An invitation that failed because of an outage can be used again.
- The first admin is created in Keycloak.
- This replaces the hint on the registration page from ADR 017. The page of the invitation now says that only an admin can reset a password.
