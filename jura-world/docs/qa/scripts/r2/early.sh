#!/bin/zsh
# early-game survival, human bot v1, first 120 sim-seconds. 2 browsers at a time (baseline 4173 vs proposal P-E 4175) to avoid CPU contention.
N=${1:-4}
for d in normal challenge; do
  for i in $(seq 1 $N); do
    PORT=4173 node human.mjs $d f0-$d-$i desktop 120 > /tmp/f0-$d-$i.log 2>&1 &
    PORT=4175 node human.mjs $d f1-$d-$i desktop 120 > /tmp/f1-$d-$i.log 2>&1 &
    wait
  done
done
