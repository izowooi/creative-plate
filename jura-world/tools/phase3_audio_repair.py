#!/usr/bin/env python3
"""Produce the four missing benign SFX with the requested specialist SFX model."""
import json
from pathlib import Path
import subprocess
import requests
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'art-src/phase3/audio'
prompts={
'sfx_bomb':('A single friendly party balloon pop followed by tiny glitter chimes. Bright playful cartoon sound effect, gentle, isolated, no voice or music.',1),
'sfx_unlock':('Three welcoming ascending toy piano notes for meeting a new animal friend. Gentle cheerful game sound effect, isolated, no voice.',1),
'sfx_clear':('A happy celebratory toy xylophone and bell jingle for finishing a picnic. Bright playful game sound effect, no voice.',3),
'sfx_combo':('Three tiny soft bouncy bubble pops rising in pitch. Cute isolated cartoon game sound effect, no voice or music.',1)}
for key,(prompt,duration) in prompts.items():
 dst=OUT/f'{key}.source'
 if dst.exists():continue
 params=['--prompt',prompt,'--duration',str(duration)]
 def call(args):
  p=subprocess.run(['higgsfield',*args,'--json'],capture_output=True,text=True)
  if p.returncode:raise RuntimeError('CLI request failed; private response suppressed')
  return json.loads(p.stdout)
 ledger_path=OUT/'ledger.json';ledger=json.loads(ledger_path.read_text())
 cost=float(call(['generate','cost','mirelo_text_to_audio',*params])['credits'])
 assert sum(x['reserved_credits'] for x in ledger)+cost<=80
 ledger.append({'key':key,'model':'mirelo_text_to_audio','reserved_credits':cost,'status':'submitted','prompt':prompt})
 ledger_path.write_text(json.dumps(ledger,ensure_ascii=False,indent=2)+'\n')
 try:
  jobs=call(['generate','create','mirelo_text_to_audio',*params,'--wait'])
  j=jobs[0] if isinstance(jobs,list) else jobs
  url=j.get('result_url')
  if not url:raise RuntimeError('No audio output')
  r=requests.get(url,timeout=180);r.raise_for_status();dst.write_bytes(r.content)
  ledger[-1]['status']='downloaded';print('ok',key,cost,flush=True)
 except Exception as e:ledger[-1]['status']='failed';print('failed',key,type(e).__name__,flush=True)
 ledger_path.write_text(json.dumps(ledger,ensure_ascii=False,indent=2)+'\n')
