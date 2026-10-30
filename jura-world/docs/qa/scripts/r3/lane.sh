#!/bin/bash
# usage: lane.sh <waitlog> <diff:seed> ...  — waits for DONE in <waitlog>, then runs the sims sequentially (one browser per lane).
W=$1; shift
until grep -q DONE "$W" 2>/dev/null; do sleep 5; done
for spec in "$@"; do d=${spec%%:*}; s=${spec##*:}; tag="s-$d-$s"; [ "${spec##*:}" = "${s}" ] && :
  if [[ "$d" == *repro ]]; then dd=${d%repro}; tag="s-$dd-$s-repro"; d=$dd; fi
  SEED=$s MANUAL_STEP=1 node sim.mjs $d $tag desktop 15 > /tmp/qa3-$tag.log 2>&1
done
