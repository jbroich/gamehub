# ADR 024: Invitations for Groups

Status: Accepted · 2026-12-27

## Context

ADR 022 only knows invitations for one person, and rejected a shared code because it gets around and cannot be revoked for a single person. In practice, a whole group sits together or talks in a voice chat, and the admin has to create a link for everyone.

## Decision

An admin can also create an invitation for a group. It lasts 15 minutes and is good for 20 accounts at most, both can be configured. It can create players and developers, but never admins. An admin sees how many have joined and can revoke it at any time. Invitations for one person stay as they are, and are the default.

This adds to ADR 022, everything else in it still applies.

## Alternatives

- A shared link without a limit: whoever finds it in a chat months later gets an account.
- Several links at once: safer, but somebody has to hand them out one by one.
- The admin approves everyone who used the link: more control, but one more step for the admin while everybody is waiting.

## Consequences

- Within the 15 minutes, everybody who gets hold of the link can create an account. The number in the list of invitations shows it, and an admin can delete accounts in Keycloak.
- The time counts until the account is created. Whoever takes longer needs a new link.
- The invitation stays until it expires, even if it is used up. It still says nothing about who used it.
