#!/usr/bin/env bash
# Prüft, ob die laufende lokale Umgebung so eingerichtet ist, wie Hub und Spiele sie erwarten.
set -euo pipefail

keycloak=http://localhost:8180
game_host=gs-check.play.localhost

cleanup() { docker rm -f gamehub-check >/dev/null 2>&1 || true; }
trap cleanup EXIT

echo "PostgreSQL nimmt Verbindungen an"
docker compose exec -T -e PGPASSWORD=gamehub-local postgres \
  psql -h 127.0.0.1 -U gamehub -d gamehub -tAc 'select 1' | grep -qx 1

echo "Keycloak nennt die erwartete Adresse"
curl -fsS "$keycloak/realms/gamehub/.well-known/openid-configuration" |
  jq -e --arg issuer "$keycloak/realms/gamehub" '.issuer == $issuer' >/dev/null

echo "Testbenutzer haben die richtigen Rollen"
token=$(curl -fsS "$keycloak/realms/master/protocol/openid-connect/token" \
  -d grant_type=password -d client_id=admin-cli -d username=admin -d password=admin-local | jq -r .access_token)
check_role() {
  local id
  id=$(curl -fsS -H "Authorization: Bearer $token" \
    "$keycloak/admin/realms/gamehub/users?username=$1&exact=true" | jq -er '.[0].id')
  curl -fsS -H "Authorization: Bearer $token" \
    "$keycloak/admin/realms/gamehub/users/$id/role-mappings/realm/composite" |
    jq -e --arg role "$2" 'any(.[]; .name == $role)' >/dev/null
}
check_role mia PLAYER
check_role jonas PLAYER
check_role dev DEVELOPER
check_role admin ADMIN

echo "Traefik leitet Spieladressen an Container weiter"
docker run -d --name gamehub-check --network gamehub-games \
  -l traefik.enable=true \
  -l "traefik.http.routers.gamehub-check.rule=Host(\`$game_host\`)" \
  -l traefik.http.services.gamehub-check.loadbalancer.server.port=80 \
  traefik/whoami:v1.12.0 >/dev/null
curl -fsS --retry 10 --retry-delay 1 --retry-all-errors \
  --resolve "$game_host:8088:127.0.0.1" "http://$game_host:8088/" | grep -q "Host: $game_host"

echo "Lokale Umgebung ist in Ordnung"
