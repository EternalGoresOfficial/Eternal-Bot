#!/usr/bin/env bash
set -euo pipefail
umask 077
cd /opt/eternal-bot
export GIT_TERMINAL_PROMPT=0
repo=EternalGoresOfficial/Eternal-Bot
origin="https://github.com/$repo.git"

head_sha() {
  timeout 30 git ls-remote --exit-code "$origin" refs/heads/main | cut -f1
}

# Git repositories may use SHA-1 or SHA-256 object IDs.
valid_sha() {
  [[ $1 =~ ^([0-9a-f]{40}|[0-9a-f]{64})$ ]]
}

sha=$(head_sha)
valid_sha "$sha" || { echo "Invalid main revision" >&2; exit 1; }
previous=
if [[ -f current ]]; then
  previous=$(<current)
  valid_sha "$previous" || { echo "Invalid current revision" >&2; exit 1; }
  if [[ $sha == "$previous" ]]; then exit 0; fi
fi

# Check only a push to main for this exact commit, never a pull request.
api="https://api.github.com/repos/$repo/actions/workflows/ci.yml/runs"
result=$(curl -fsS --max-time 25 "$api?branch=main&event=push&head_sha=$sha&per_page=1" |
  python3 -c '
import json, sys
runs = json.load(sys.stdin)["workflow_runs"]
run = runs[0] if runs else {}
if run.get("head_sha") == sys.argv[1] and run.get("event") == "push" and run.get("head_branch") == "main":
    print(run.get("conclusion") or "pending")
else:
    print("pending")
' "$sha")
if [[ $result != success ]]; then
  echo "Waiting for CI on $sha ($result)"
  exit 0
fi

work=$(mktemp -d /opt/eternal-bot/build.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
git clone --quiet --depth 1 --no-tags --branch main "$origin" "$work/repo"
[[ $(git -C "$work/repo" rev-parse HEAD) == "$sha" ]] || exit 0

# Limit build containers on a shared Docker host. Never build from the env directory.
DOCKER_BUILDKIT=0 docker build --cpu-period=100000 --cpu-quota=50000 --memory=384m \
  --label "org.opencontainers.image.revision=$sha" \
  --tag "eternal-bot:$sha" "$work/repo"
[[ $(head_sha) == "$sha" ]] || exit 0

start_bot() {
  export ETERNAL_BOT_IMAGE="eternal-bot:$1"
  docker compose up -d --no-build --pull never bot || return 1
  local id
  id=$(docker compose ps -q bot) || return 1
  [[ -n $id ]] || return 1
  for ((n=0; n<30; n++)); do
    if docker logs --tail 20 "$id" 2>&1 | grep -Fxq 'Eternal Gores bot is ready.' &&
       [[ $(docker inspect -f '{{.State.Running}}' "$id") == true ]]; then
      return 0
    fi
    sleep 2
  done
  return 1
}

if ! start_bot "$sha"; then
  echo "Bot $sha failed its readiness check" >&2
  if [[ -n $previous ]]; then
    echo "Restoring $previous"
    start_bot "$previous"
  fi
  exit 1
fi

printf '%s\n' "$sha" > "$work/current"
mv "$work/current" current
echo "Eternal Bot $sha is ready"
