#!/bin/bash
# usage: humanlane.sh <diff:seed:maxsim:tag> ...   sequential real-time human-approximation bot runs (no MANUAL_STEP).
for spec in "$@"; do IFS=: read d s m tag <<< "$spec"
  SEED=$s node human.mjs $d $tag desktop $m > /tmp/qa4-$tag.log 2>&1
done
