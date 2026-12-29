# ADR 033: Private Images Through a Login of the Hub

Status: Accepted · 2026-12-29

## Context

The hub only accepts public images, so that it needs no pull secrets and no credentials of others (ARCHITECTURE.md 1). A developer who does not want to publish the content of their image cannot take part. A private repository does not help them, because its image still has to be public.

## Decision

- **The hub gets its own account at an image registry**, at first only at `ghcr.io`. Developers give this account read access to their package. They never give the hub any credentials.
- **The account belongs to nobody and can read nothing else.** With the login of a person, every developer could submit any private image of that person.
- The login is optional configuration for each registry under `gamehub.registry`. Without it, everything stays as it is.
- **The hub asks without the login first**, and only again with it if the image seems to be missing. So a public image never depends on the login.
- The hub stores with each version whether it needed the login. **Only instances of these versions get the pull secret**, set by the hub on the Pod. Existing versions count as public.
- The pull secret is a Sealed Secret in `gamehub-games` and comes from `gitops`, like the login of the hub. The hub only knows its name. The local Docker adapter reads the login from its own configuration.
- The admin sees during the review that an image is private. **A private image always waits for an approval**, also with automatic updates (ADR 023), unless the active version already uses the same package. Otherwise, a developer could submit the private image of somebody else, and nobody would notice.

## Alternatives

- Credentials of each developer: GitHub only offers classic tokens for packages, and those can read every package of their owner. The hub would have to encrypt, renew and delete them.
- The pull secret on the ServiceAccount: needs no change to the hub, but every instance would use it. Tried with the K3s version of the server and a small test registry: if the registry refuses the login, Kubernetes does not try again without it. An expired token would then also stop games with public images. With a login for `docker.io`, it would stop all games, because the check from ADR 021 loads its image from there.
- A pull secret limited to the packages of certain developers: every new developer would need a change in `gitops`.
- Copying images to our own registry: also solves deleted images, but needs new infrastructure. It stays an option for later, and would still need this login to copy private images.

## Consequences

- Somebody has to create the account and renew its token, in two Sealed Secrets. If the token expires, private games no longer start, unless their image is still on the server. Public ones are not affected.
- Whoever gets the token can load all private images that the account may read. Games cannot reach it: they have no access to Kubernetes, and the pull secret is not part of their environment.
- An image that becomes private after its submission no longer loads. The developer has to submit a new version.
- A private image is only hidden from the public. The admin of the server can still read it.
- The schema, the API and the review page get one more field. In the contract, the rule that images are public becomes looser, which breaks no existing game.
