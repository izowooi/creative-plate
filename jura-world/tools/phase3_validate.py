#!/usr/bin/env python3
"""Verify asset delivery contracts independently of generation and finalization."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import subprocess
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
A=ROOT/'public/assets'
DATA=ROOT/'art-src/phase3'
def main():
 parser=argparse.ArgumentParser();parser.add_argument('--priority',choices=['P0','P1','P2']);args=parser.parse_args()
 manifest=json.loads((A/'manifest.json').read_text());requests=json.loads((DATA/'requests.json').read_text())
 keys=[x['key'] for x in manifest];assert len(keys)==len(set(keys)),'Duplicate keys'
 expected=[r for r in requests if not args.priority or r['priority']==args.priority]
 missing=[r['id'] for r in expected if r['id'] not in keys];assert not missing,missing
 checked=[]
 for e in manifest:
  key=e['key'];p=ROOT/'public'/e['path'].lstrip('/');assert p.is_file(),key
  assert p.resolve().is_relative_to(A.resolve()),key
  record={'key':key,'path':e['path'],'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
  if e['type']=='audio':
   probe=json.loads(subprocess.run(['ffprobe','-v','quiet','-show_streams','-show_format','-of','json',str(p)],capture_output=True,text=True,check=True).stdout)
   s=probe['streams'][0];assert s['sample_rate']=='48000',key
   assert s['channels']==(2 if key.startswith('bgm') else 1),key
   duration=float(probe['format']['duration']);record.update(duration=duration,channels=s['channels'])
   if key.startswith('bgm'):
    low,high={'bgm_title':(60,75),'bgm_meadow':(90,120),'bgm_boss':(60,90)}[key];assert low-.01<=duration<=high+.01,key
  else:
   im=Image.open(p);im.load();assert im.mode=='RGBA',key
   alpha=im.getchannel('A');assert alpha.getbbox(),key
   record.update(width=im.width,height=im.height,alphaRange=list(alpha.getextrema()))
   if key.startswith('tile_'):
    rgb=np.array(im);assert np.array_equal(rgb[0],rgb[-1]),key;assert np.array_equal(rgb[:,0],rgb[:,-1]),key
   else:
    assert alpha.getextrema()[0]==0,key
    a=np.array(alpha);assert max(a[0].max(),a[-1].max(),a[:,0].max(),a[:,-1].max())<=4,(key,'edge clipping')
   if e['type']=='spritesheet':
    fw,fh,n=e['frameWidth'],e['frameHeight'],e['frames'];assert im.size==(fw*n,fh),(key,'frame layout')
    for i in range(n):assert alpha.crop((i*fw,0,(i+1)*fw,fh)).getbbox(),(key,i)
   if key.startswith('portrait_'):assert im.size==(256,256),key
   if key.startswith('character_') and not key.endswith('_base'):
    c=key.split('_')[1];assert im.size==Image.open(A/f'characters/{c}/sprite.png').size,key
  checked.append(record)
 report={'priority':args.priority or 'ALL','requested':len(expected),'covered':len(expected)-len(missing),'manifestEntries':len(manifest),'types':dict(Counter(e['type'] for e in manifest)),'validated':checked}
 (DATA/f'validation-{args.priority or "all"}.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
 print('PASS',report['priority'],report['covered'],'requested;',len(checked),'manifest entries; paths, frames, alpha, tile seams, audio sample rates/channels verified')
if __name__=='__main__':main()
