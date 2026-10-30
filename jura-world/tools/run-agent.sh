#!/bin/bash
# Usage: tools/run-agent.sh <role-tag> <brief.md> [effort]   — runs a codex (gpt-6.1-sol) role agent in jura-world
set -u
cd "$(dirname "$0")/.."
TAG=$1; BRIEF=$2; EFFORT=${3:-high}
LOG=${AGENT_LOG_DIR:-/tmp}/$TAG.log
codex exec --dangerously-bypass-approvals-and-sandbox --skip-git-repo-check \
  -c model_reasoning_effort="$EFFORT" -C "$PWD" \
  -o "docs/pd/reports/$TAG.md" "$(cat "$BRIEF")" > "$LOG" 2>&1 < /dev/null
echo "exit $? -> docs/pd/reports/$TAG.md (log $LOG)"
