#!/usr/bin/env bash
# Checks that an image of the hub starts under the restrictions of the cluster and serves the
# frontend. Needs Docker and a free port 5432.
#
#   ./scripts/check-image.sh gamehub:local
set -euo pipefail
image=${1:?The name of the image is missing}
container=gamehub-image-check
cd "$(dirname "$0")/.."

cleanup() { docker rm -f "$container" >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup

docker compose up --wait postgres
# Keycloak is not running, because the hub has to start without it as well.
docker run -d --name "$container" --network host \
  --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges --memory 768m \
  --env SPRING_PROFILES_ACTIVE=local --env GAMEHUB_DOCKER_ENABLED=false \
  --env SERVER_PORT=18080 --env GAMEHUB_GAMEAPI_PORT=18081 "$image" >/dev/null

expect() { # <description> <command...>
  echo "$1"
  if ! "${@:2}"; then
    docker logs --tail 50 "$container" >&2
    exit 1
  fi
}
get() { curl -fsS "http://localhost:18080$1"; }
is_ready() { curl -fsS --retry 60 --retry-delay 1 --retry-all-errors http://localhost:18080/actuator/health/readiness >/dev/null 2>&1; }
has_numeric_user() { [[ $(docker image inspect "$image" --format '{{.Config.User}}') =~ ^[1-9][0-9]*$ ]]; }
serves_page() { get "$1" | grep '<div id="root">' >/dev/null; }
serves_script() { get "$(get / | grep -o '/assets/[^"]*\.js' | head -n 1)" >/dev/null; }
asks_for_login() { [[ $(curl -s -o /dev/null -w '%{http_code}' "http://localhost:18080$1") == 401 ]]; }
hides_pages_from_games() { [[ $(curl -s -o /dev/null -w '%{http_code}' http://localhost:18081/lobby) == 401 ]]; }

expect "The hub starts" is_ready
expect "It does not run as root" has_numeric_user
expect "It serves the frontend" serves_page /
expect "Also under the address of a page" serves_page /lobby
expect "With its scripts" serves_script
expect "It answers calls, but shows nothing without a login" asks_for_login /api/v1/games
echo
expect "Games do not get the frontend" hides_pages_from_games
echo "The image is OK"
