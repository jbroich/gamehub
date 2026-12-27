#!/usr/bin/env bash
# Writes the digest of a new image into the repository that describes the cluster, where Argo CD
# finds it. Only called by the job "deliver" in .github/workflows/ci.yml.
#
#   DEPLOY_KEY=<private key> ./scripts/deliver.sh <repository> <file> <image> <digest>
set -euo pipefail
repository=$1
file=$2
image=$3
digest=$4

if [[ ! $digest =~ ^sha256:[0-9a-f]{64}$ ]]; then
  echo "\"$digest\" is not a digest" >&2
  exit 1
fi
if [[ -z ${DEPLOY_KEY:-} ]]; then
  echo "The secret GITOPS_DEPLOY_KEY is missing in the environment \"gitops\"" >&2
  exit 1
fi

folder=$(mktemp -d)
trap 'rm -rf "$folder"' EXIT
(umask 077 && printf '%s\n' "$DEPLOY_KEY" >"$folder/key")
# From the page "GitHub's SSH key fingerprints" in its documentation. Asking the server for its own key would prove nothing.
echo "github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl" >"$folder/known_hosts"
export GIT_SSH_COMMAND="ssh -i $folder/key -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$folder/known_hosts"

git clone --quiet --depth 1 --branch main "$repository" "$folder/repository"
cd "$folder/repository"
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

if [[ ! -f $file ]]; then
  echo "$file does not exist yet, so there is nothing to deliver to"
  exit 0
fi

# Replaces the digest that belongs to this image and nothing else.
write_digest() {
  python3 -I - "$file" "$image" "$digest" <<'PYTHON'
import re, sys

path, image, digest = sys.argv[1:]
with open(path) as file:
    content = file.read()
changed, count = re.subn(
    r"(name:\s*" + re.escape(image) + r"\s*[,\n]\s*digest:\s*)sha256:[0-9a-f]{64}",
    lambda match: match.group(1) + digest,
    content,
)
if count != 1:
    sys.exit(f"{path} has to contain the digest of {image} exactly once, right after its name")
with open(path, "w") as file:
    file.write(changed)
PYTHON
}

for attempt in 1 2 3 4 5; do
  write_digest
  if git diff --quiet; then
    echo "$digest is already there"
    exit 0
  fi
  git commit --quiet --all --message "chore(gamehub): deliver ${GITHUB_SHA:-a new version}"
  if git push --quiet origin main; then
    echo "Delivered $digest"
    exit 0
  fi
  # Somebody else was faster.
  echo "Attempt $attempt did not work, trying again"
  sleep "$attempt"
  git fetch --quiet --depth 1 origin main
  git reset --quiet --hard origin/main
done
echo "Could not write to the repository" >&2
exit 1
