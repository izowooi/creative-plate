#!/bin/bash
# Attention.md가 바뀌면 그 파일만 커밋하고 push한다. 사람이 언제든 GitHub에서 확인할 수 있게 하기 위함.
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)" || exit 1
F=jura-world/Attention.md
while true; do
  if [ -n "$(git status --porcelain -- "$F")" ]; then
    git commit -q -m "jura-world: Attention.md 갱신

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- "$F" \
      && git push -q origin main 2>&1 | tail -1 \
      && echo "$(date '+%H:%M:%S') pushed $(git log --oneline -1)"
  fi
  sleep 30
done
