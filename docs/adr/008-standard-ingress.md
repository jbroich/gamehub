# ADR 008: Standard-Ingress für Spielinstanzen

Status: Angenommen · 25.12.2026

## Kontext

Jede Partie braucht eine eigene Subdomain.

## Entscheidung

Kubernetes-`Ingress`, das Wildcard-Zertifikat liegt zentral bei Traefik.

## Alternativen

Traefik-`IngressRoute`: unnötige Bindung an Traefik.

## Folgen

Spiele haben keinen Zugriff auf den privaten Schlüssel.
