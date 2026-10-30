#!/usr/bin/env python3
"""48-kHz masters, measured BGM loudness, short SFX and game OGG derivatives."""
from pathlib import Path
import json
import math
import re
import subprocess
import tempfile
import numpy as np
import soundfile as sf
ROOT=Path(__file__).resolve().parents[1]
SRC=ROOT/'art-src/phase3/audio'
PUBLIC=ROOT/'public/assets/audio'
ROWS=json.loads((ROOT/'art-src/phase3/requests.json').read_text())
RATE=48000

def run(args):
 p=subprocess.run(args,capture_output=True,text=True)
 if p.returncode:raise RuntimeError('Audio conversion failed (private output suppressed)')
 return p

def convert(path,rate=1.):
 # Decode all model formats with ffmpeg; URLs and service identifiers are never written.
 with tempfile.TemporaryDirectory() as tmp:
  wav=Path(tmp)/'decode.wav'
  run(['ffmpeg','-y','-v','error','-i',str(path),'-ar',str(RATE),'-ac','2','-f','wav',str(wav)])
  x,_=sf.read(wav,dtype='float32',always_2d=True)
 return x

def normalize_bgm(x,key):
 with tempfile.TemporaryDirectory() as tmp:
  inp=Path(tmp)/'input.wav';out=Path(tmp)/'out.wav';sf.write(inp,x,RATE,subtype='PCM_24')
  base=['ffmpeg','-y','-hide_banner','-i',str(inp)]
  p=run(base+['-af','loudnorm=I=-18:TP=-1.5:LRA=11:print_format=json','-f','null','-'])
  m=json.loads(p.stderr[p.stderr.rfind('{'):p.stderr.rfind('}')+1])
  filt=f"loudnorm=I=-18:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true"
  run(base+['-af',filt,'-ar',str(RATE),'-c:a','pcm_s24le',str(out)])
  y,_=sf.read(out,dtype='float32',always_2d=True)
 return y

def loop_audio(x):
 # Circular 25-ms bridge removes waveform discontinuity without a silent edge or volume fade.
 n=min(1200,len(x)//20);mean=(x[-1]+x[0])/2
 w=np.linspace(0,1,n,dtype='float32')[:,None]
 x[:n]=mean*(1-w)+x[:n]*w
 x[-n:]=x[-n:]*(1-w)+mean*w
 return x

def export(key,x,kind):
 master=SRC/'masters'/f'{key}.wav';master.parent.mkdir(parents=True,exist_ok=True)
 sf.write(master,x,RATE,subtype='PCM_24')
 out=PUBLIC/kind/f'{key}.ogg';out.parent.mkdir(parents=True,exist_ok=True)
 run(['ffmpeg','-y','-v','error','-i',str(master),'-c:a','libvorbis','-q:a','5',str(out)])
 return master

def main():
 report=[]
 for r in ROWS:
  if r['kind'] not in ('bgm','sfx'):continue
  key=r['id'];p=SRC/f'{key}.source'
  revised=p.with_name(p.name+'-v2')
  if revised.exists():p=revised
  if not p.exists():print('missing',key);continue
  x=convert(p)
  if r['kind']=='bgm':
   duration={'bgm_title':64.,'bgm_meadow':90.1,'bgm_boss':69.12}[key]
   x=x[:round(duration*RATE)]
   # Equal-power circular overlap joins the final 100ms directly to the opening groove.
   n=4800;w=np.linspace(0,1,n,dtype='float32')[:,None]
   bridge=x[-n:]*np.cos(w*np.pi/2)+x[:n]*np.sin(w*np.pi/2)
   x=np.concatenate([bridge,x[n:-n]])
   x=normalize_bgm(x,key);x=loop_audio(x)
   # The master and OGG contain no inserted silence, intro or fade.
  else:
   x=x.mean(axis=1)
   duration=float(re.search(r'([0-9.]+)초',r['spec']).group(1));n=round(duration*RATE)
   # Find the first meaningful event at -36 dB relative to its peak, avoiding model preroll.
   peak=np.max(np.abs(x));active=np.flatnonzero(np.abs(x)>max(.001,peak*.016))
   start=max(0,int(active[0])-96) if len(active) else 0
   x=x[start:start+n];x=np.pad(x,(0,max(0,n-len(x))))
   rms=np.sqrt(np.mean(x*x));gain=min(.08/max(rms,1e-8),10**(-6/20)/max(np.max(np.abs(x)),1e-8));x*=gain
   nfade=min(192,len(x)//4);x[:nfade]*=np.linspace(0,1,nfade);x[-nfade:]*=np.linspace(1,0,nfade)
  master=export(key,x,r['kind'])
  row={'key':key,'master':str(master.relative_to(ROOT)),'sampleRate':RATE,'channels':2 if x.ndim>1 else 1,'duration':round(len(x)/RATE,6),'samplePeakDb':round(20*math.log10(max(np.max(np.abs(x)),1e-9)),2)}
  if r['kind']=='bgm':
   p=run(['ffmpeg','-hide_banner','-i',str(master),'-af','loudnorm=I=-18:TP=-1:LRA=11:print_format=json','-f','null','-'])
   m=json.loads(p.stderr[p.stderr.rfind('{'):p.stderr.rfind('}')+1]);row.update(integratedLUFS=m['input_i'],truePeakDb=m['input_tp'],boundaryStep=float(np.max(np.abs(x[-1]-x[0]))))
  report.append(row);print('ready',key,row['duration'],flush=True)
  if key in ('sfx_block','sfx_combo'):
   from scipy.signal import resample
   variants=[]
   for name,ratio in [('low',2**(-3/12)),('mid',1),('high',2**(3/12))]:
    v=resample(x,max(1,round(len(x)/ratio)))
    v=np.pad(v,(0,max(0,len(x)-len(v))))[:len(x)]
    nf=min(192,len(v)//4);v[-nf:]*=np.linspace(1,0,nf)
    export(key+'_'+name,v,'sfx');variants.append(key+'_'+name)
   row['variants']=variants
 (SRC/'audio-validation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':main()
