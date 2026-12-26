# ADR 017: No Email Addresses

Status: Accepted · 2026-12-26

## Context

Email addresses are personal data. The GameHub should store as little of it as possible, also because of the GDPR. The hub never needed them, but Keycloak asks for them by default and uses them to reset passwords.

## Decision

Players register with a username and a password only. A rule in the realm rejects email addresses, even if an admin tries to set one. Names are not asked for either. An admin resets forgotten passwords.

## Alternatives

- Optional email address: most players would enter one, so the data would exist anyway.
- Login through another provider such as Google or Discord: passes data on to third parties.
- Passkeys: a good addition later, but losing the device would lead to the same problem.

## Consequences

- Without an admin, there is no way back into an account. The registration page says so. The admin has to make sure who is asking.
- No email server is needed.
- Usernames are still personal data. Players can delete their account themselves.
- Keycloak does not allow removing the attribute `email`, so it exists, but stays empty.
