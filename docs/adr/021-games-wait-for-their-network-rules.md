# ADR 021: Games Wait for Their Network Rules

Status: Accepted · 2026-12-27

## Context

Work package 0.3 tried the riskiest parts of the infrastructure with a small test game, first in a copy with the same K3s version (v1.37.2), then on the VPS.

| Question | Result | Where |
|---|---|---|
| Wildcard certificate | cert-manager gets it from Let's Encrypt through DNS-01 at Cloudflare. As Traefik's default certificate it is used for the game, and pages with their own certificate keep theirs | VPS |
| Profile `restricted` | The game runs with it, a pod without the settings is refused | VPS, refusal in the copy |
| Allowed connections | The game reaches port 8081 of the hub | VPS |
| Blocked connections | Not the database, the internet, the Kubernetes API or the server itself | VPS |
| Public addresses from inside the cluster | Reachable, there is no need for internal detours | VPS |
| Time until the rules take effect | 0.04 to 0.13 seconds after the start. Until then, the game reached everything that does not protect itself | Copy, five starts |
| Memory | 5.2 of 7.8 GiB are available. Hub, Keycloak and PostgreSQL need about 1.6 GiB without load | VPS, platform measured locally |
| Open ports | 22, 80 and 443. Before, 6443 and 10250 were open as well | VPS |

The hub and the database were small stand-ins that only listen on the same ports. Keycloak is not on the VPS yet, its address leads to the same Traefik as the one of the game.

A tenth of a second is enough to send something to the internet or to look around in the cluster.

## Decision

Every game instance gets an init container that tries to reach the Kubernetes API, which is forbidden for games. It ends as soon as this no longer works, and only then does the game start. If the API is still reachable after several seconds, the instance fails instead of running without protection. The hub adds the init container, games do not notice it.

The hub and the databases have their own rules for incoming connections as well.

## Alternatives

- Accept the short window: every game could use it, and nobody would notice.
- A different network plugin that blocks before the start, such as Cilium: more memory and a change to a server that other projects use.
- A fixed waiting time: too long most of the time, and too short under load without anyone noticing.

## Consequences

- With the init container, the test game reached none of the forbidden addresses in any start.
- A start takes about one second longer.
- Work package 5.1 needs a small image for it, pinned to a digest like every other image.
- The check also passes if the Kubernetes API does not answer for another reason at that moment. The rules of the hub and the databases do not depend on it.
- The quota for games stays at 2 GB, which is eight games of 256 MB.
- The firewall is a separate nftables table on the public network interface, loaded by a systemd service. It does not touch the rules of K3s and Docker. SSH only accepts keys, and `root` cannot log in.
