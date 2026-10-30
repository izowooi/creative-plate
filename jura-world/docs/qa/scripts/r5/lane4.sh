#!/bin/bash
# usage: lane4.sh <diff:seed> ...  — sequential seeded autopilot 15-min runs (one browser per lane).
for spec in "$@"; do d=${spec%%:*}; s=${spec##*:}; tag="s-$d-$s"
  SEED=$s MANUAL_STEP=1 node sim.mjs $d $tag desktop 15 > /tmp/qa4-$tag.log 2>&1
done
