# ADR 023: Automatic Updates for Trusted Developers

Status: Accepted · 2026-12-27

## Context

Every version of a game needs a submission and an approval by an admin, who approves exactly one digest. That protects the server from code that nobody has looked at. In practice, the developers are friends who improve their games while the group plays them. An approval for each small change interrupts everyone, and the admin does not read the code anyway.

## Decision

An admin can turn on automatic updates for a single game. This is an approval in advance for everything its developer publishes.

- Before a session starts, the hub asks the image registry what is behind the tag of the active version. A new image becomes a version of its own that counts as approved, named after the submitted version and the start of the digest, for example `1.0.0+46b97402a900`. Submitted versions never contain a plus sign.
- New manifests of this game are approved as soon as they are submitted.
- Instances still start with a digest and never with a tag. So it stays visible which image a session played, and running sessions keep theirs.
- If the registry does not answer or the image cannot be used, the game starts with the version it has. The developer sees what is wrong with the image.
- An image that was withdrawn or rejected does not come back through an update.
- It is off for every new game, and turned off when the developer deletes their account.

## Alternatives

- Starting instances with the tag `latest`: shorter, but Kubernetes could mix old and new images, nobody would know what a session played, and there would be no way back.
- A setting for all games together: a single stranger among the developers would turn the approval off for everyone.
- Asking the registries regularly instead of at the start: an update would arrive with a delay, and most calls would be in vain.
- The developer reports a new image with an access token: needs another secret in every pipeline.

## Consequences

- Code that nobody has looked at runs on the server. The same is true for whoever takes over the account of such a developer. What an instance can do does not change: no internet, no access to databases or other projects, limited memory and CPU (ARCHITECTURE.md 8.3).
- Starting such a game also waits for the answer of the registry. If it does not answer, the game starts after the time limit for registries, five seconds.
- The rule that an admin approves every digest now has this exception.
