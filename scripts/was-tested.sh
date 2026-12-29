#!/usr/bin/env bash
# Tells whether the checks of a pull request have already passed for exactly the code of this merge
# commit. Prints "true" or "false". Only called by the job "tested" in .github/workflows/ci.yml,
# see ADR 034. Needs gh and a token that may read the code and the workflow runs.
#
#   ./scripts/was-tested.sh <repository> <commit>
set -euo pipefail
repository=$1
merge=$2

say_no() {
  echo "$1, so the checks have to run" >&2
  echo false
  exit 0
}

read -r merged_tree base head more < <(gh api "repos/$repository/commits/$merge" \
  --jq '[.commit.tree.sha, .parents[].sha] | join(" ")') || true
if [[ -z ${head:-} || -n ${more:-} ]]; then say_no "$merge is not the merge of a pull request"; fi

# The checks of a pull request run on its merge with main at that time. If the pull request contains
# all of main, that is the same as the pull request itself, no matter when they ran.
missing=$(gh api "repos/$repository/compare/$base...$head" --jq .behind_by)
if [[ $missing != 0 ]]; then say_no "The pull request did not contain the latest main"; fi
head_tree=$(gh api "repos/$repository/commits/$head" --jq .commit.tree.sha)
if [[ $head_tree != "$merged_tree" ]]; then say_no "The merge has changed the code"; fi

# The latest one counts, because somebody may have run the checks again.
result=$(gh api "repos/$repository/actions/workflows/ci.yml/runs?event=pull_request&head_sha=$head&per_page=1" \
  --jq '.workflow_runs[0].conclusion')
if [[ $result != success ]]; then say_no "The checks of the pull request have not passed"; fi

echo "The checks have passed for the same code in $head" >&2
echo true
