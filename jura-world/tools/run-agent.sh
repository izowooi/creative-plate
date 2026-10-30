#!/bin/bash
# 팩토리 공정 실행기: 브리프 하나를 지정한 엔진(모델)으로 돌리고 마지막 보고를 docs/pd/reports/<tag>.md에 남긴다.
# Usage: tools/run-agent.sh <tag> <brief.md> [engine] [effort]
#   engine: sol (codex gpt-6.1-sol, 기본) | sonnet (claude sonnet 5.5) | gemini (agy gemini 4) | opus (claude opus 5.5)
set -u
cd "$(dirname "$0")/.."
TAG=$1; BRIEF=$2; ENGINE=${3:-sol}; EFFORT=${4:-high}
LOG=${AGENT_LOG_DIR:-/tmp}/$TAG.log
OUT=docs/pd/reports/$TAG.md
PROMPT="$(cat "$BRIEF")"
START=$(date +%s)
case "$ENGINE" in
  sol)
    codex exec --dangerously-bypass-approvals-and-sandbox --skip-git-repo-check \
      -c model_reasoning_effort="$EFFORT" -C "$PWD" -o "$OUT" "$PROMPT" > "$LOG" 2>&1 < /dev/null ;;
  sonnet|opus)
    claude -p --model "$ENGINE" --effort "$EFFORT" --dangerously-skip-permissions "$PROMPT" > "$OUT" 2> "$LOG" < /dev/null ;;
  gemini)
    agy --model "gemini-4-argon-$([ "$EFFORT" = low ] && echo low || echo high)" --dangerously-skip-permissions \
      -p "$PROMPT" > "$OUT" 2> "$LOG" < /dev/null ;;
  *) echo "unknown engine $ENGINE"; exit 2 ;;
esac
RC=$?
printf '%s\t%s\t%s\t%s\texit=%s\t%ss\n' "$(date '+%Y-%m-%d %H:%M')" "$TAG" "$ENGINE" "$EFFORT" "$RC" "$(( $(date +%s) - START ))" >> docs/pd/factory-log.tsv
echo "exit $RC -> $OUT (engine $ENGINE, log $LOG)"
