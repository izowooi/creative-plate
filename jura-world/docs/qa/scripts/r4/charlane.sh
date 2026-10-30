#!/bin/bash
# usage: charlane.sh <character:seed> ...  — normal difficulty autopilot runs with another start character (natural-play evolution DPS).
for spec in "$@"; do c=${spec%%:*}; s=${spec##*:}
  SEED=$s MANUAL_STEP=1 UNLOCK=1 node sim.mjs normal s-normal-$c-$s desktop 15 $c > /tmp/qa3-c-$c-$s.log 2>&1
done
