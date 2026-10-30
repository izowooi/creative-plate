#!/usr/bin/env python3
"""Budget-limited Higgsfield audio production. Never persists service IDs or URLs."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import threading
import requests
import re
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'art-src/phase3/audio'
LEDGER=OUT/'ledger.json'
LOCK=threading.Lock()
ROWS=json.loads((ROOT/'art-src/phase3/requests.json').read_text())
PROMPTS={
'hit':'one cute dry wooden toy tok tap', 'pop':'one soft airy cotton puff pop',
'block':'one bright tiny toy bell ding, medium pitch', 'levelup':'cheerful rising toy xylophone fanfare, three quick notes',
'evolve':'sparkling ribbon unfurl and bright magical toy chime flourish', 'chest':'paper gift box lid pop followed by a tiny sparkling chime',
'button':'one soft rubber button click', 'hurt':'one low soft cushion thump, clear feedback, no voice',
'heal':'one warm gentle heart chime', 'magnet':'one gentle rising shwooop suction sweep',
'bomb':'one friendly balloon pop with sparkling stars, no explosion or bass boom', 'coin':'one tiny bright coin ting',
'unlock':'welcoming three note toy piano greeting', 'telegraph':'two short clear gentle toy whistle notes',
'boss':'one funny sleepy yawn-like slide whistle and a tiny cheerful marching drum pickup, no actual voice',
'revive':'two warm bouncy heart chimes rising', 'clear':'bright happy toy piano and bell celebration jingle',
'gameover':'warm reassuring descending toy piano phrase, hopeful and cozy', 'combo':'three quick soft bouncy pops, gently rising pitch'}
BGMS={
'bgm_title':(64,90,'toy piano and little bells, cozy anticipation, simple memorable playful motif'),
'bgm_meadow':(96,110,'woodblock and marimba percussion, light friendly whistled melody, relaxing picnic walking rhythm'),
'bgm_boss':(72,125,'cheerful comical march, bouncy bass, toy brass and wood percussion, sleepy capybara picnic party')}
def command(args):
 p=subprocess.run(['higgsfield',*args,'--json'],capture_output=True,text=True)
 if p.returncode:raise RuntimeError('CLI failed (private response suppressed)')
 return json.loads(p.stdout)
def persist(data):
 LEDGER.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
def generate(r):
 key=r['id'];is_bgm=r['kind']=='bgm';dst=OUT/f'{key}.source'
 if dst.exists():print('skip',key,flush=True);return
 if is_bgm:
  dur,bpm,theme=BGMS[key];model='sonilo_music'
  prompt=f'Instrumental bright casual Korean puzzle game music, {bpm} BPM, {theme}. Friendly matte pastel world. Seamless repeating full musical phrase; start immediately on beat, end precisely at a bar boundary. NO intro, outro, fade in, fade out, speech, vocals, horror, distortion, or silence. Consistent loudness and instrumentation throughout. Duration {dur} seconds.'
  params=['--prompt',prompt,'--duration',str(dur)]
 else:
  dur=float(re.search(r'([0-9.]+)초',r['spec']).group(1));model='seed_audio'
  prompt=f'Exactly ONE isolated game sound effect: {PROMPTS[key[4:]]}. Length about {dur} seconds. Immediate clean attack then natural short decay. Cute bright casual puzzle game, gentle loudness. NO speech, spoken words, narration, music bed, ambience or extra repetitions. Silence after the single effect.'
  params=['--prompt',prompt,'--sample_rate','48000','--format','wav']
 try:
  estimate=float(command(['generate','cost',model,*params])['credits'])
  with LOCK:
   ledger=json.loads(LEDGER.read_text()) if LEDGER.exists() else []
   if sum(x['reserved_credits'] for x in ledger)+estimate>80:raise RuntimeError('80 credit cap would be exceeded')
   ledger.append({'key':key,'model':model,'reserved_credits':estimate,'status':'submitted','prompt':prompt})
   persist(ledger)
  result=command(['generate','create',model,*params,'--wait','--wait-timeout','20m'])
  item=result[0] if isinstance(result,list) else result
  url=item.get('result_url')
  if not url:raise RuntimeError('No audio result')
  res=requests.get(url,timeout=180);res.raise_for_status()
  dst.write_bytes(res.content)
  with LOCK:
   ledger=json.loads(LEDGER.read_text());next(x for x in reversed(ledger) if x['key']==key)['status']='downloaded';persist(ledger)
  print('ok',key,'credits',estimate,flush=True)
 except Exception as e:print('failed',key,type(e).__name__,flush=True)
def main():
 OUT.mkdir(parents=True,exist_ok=True)
 # The first live SFX also verifies the service schema. Reuse it instead of paying twice.
 sample=Path('/tmp/jura-audio-sample.json')
 if not (OUT/'sfx_hit.source').exists() and sample.exists():
  d=json.loads(sample.read_text())[0]
  if d.get('result_url'):
   res=requests.get(d['result_url'],timeout=120);res.raise_for_status();(OUT/'sfx_hit.source').write_bytes(res.content)
   persist([{'key':'sfx_hit','model':'seed_audio','reserved_credits':0.3,'status':'downloaded','prompt':'One isolated cute soft wooden toy tap, 0.12 seconds, no speech or music.'}])
 with ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(generate,[r for r in ROWS if r['kind'] in ('bgm','sfx')]))
 print('Reserved credits:',sum(x['reserved_credits'] for x in json.loads(LEDGER.read_text())))
if __name__=='__main__':main()
