#!/usr/bin/env python3
"""Generate longer title source so a complete 64-second loop excludes the model's outro."""
import json
from pathlib import Path
import subprocess
import requests
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'art-src/phase3/audio'
dst=OUT/'bgm_title.source-v2'
if dst.exists():raise SystemExit(0)
prompt='Bright gentle instrumental casual puzzle game background music. Toy piano and small bells, 90 BPM, simple warm playful melody, cozy anticipation of a picnic. Continuous repeating steady game groove throughout all 96 seconds. No intro or outro. No fade or volume change, no vocals, voice or silence. Begin on beat with the full ensemble, finish on a bar boundary at full volume.'
params=['--prompt',prompt,'--duration','96']
def call(args):
 p=subprocess.run(['higgsfield',*args,'--json'],capture_output=True,text=True)
 if p.returncode:raise RuntimeError('CLI request failed; private output suppressed')
 return json.loads(p.stdout)
ledger_path=OUT/'ledger.json';ledger=json.loads(ledger_path.read_text());cost=float(call(['generate','cost','sonilo_music',*params])['credits']);assert sum(x['reserved_credits'] for x in ledger)+cost<=80
ledger.append({'key':'bgm_title_v2','model':'sonilo_music','reserved_credits':cost,'status':'submitted','prompt':prompt});ledger_path.write_text(json.dumps(ledger,ensure_ascii=False,indent=2)+'\n')
j=call(['generate','create','sonilo_music',*params,'--wait'])[0]
if not j.get('result_url'):raise RuntimeError('No audio result')
r=requests.get(j['result_url'],timeout=180);r.raise_for_status();dst.write_bytes(r.content);ledger[-1]['status']='downloaded';ledger_path.write_text(json.dumps(ledger,ensure_ascii=False,indent=2)+'\n');print('ok title longer source',cost)
