#!/usr/bin/env python3
"""Finalize phase-3 raster art, manifest, preview sheets and request audit, without API calls."""
import argparse
from collections import Counter
import json
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageOps
import numpy as np
from scipy import ndimage
from postprocess import trim
ROOT=Path(__file__).resolve().parents[1]
A=ROOT/'public/assets'
DATA=ROOT/'art-src/phase3'
ROWS=json.loads((DATA/'requests.json').read_text())
MAP=json.loads((DATA/'source-map.json').read_text())
S=4

def fitted(im,size,pad=4):
 im=trim(im,4);im.thumbnail((size[0]-pad*2,size[1]-pad*2),Image.Resampling.LANCZOS)
 out=Image.new('RGBA',size);out.alpha_composite(im,((size[0]-im.width)//2,(size[1]-im.height)//2));return out

def source(key):
 m=MAP[key]
 if 'reuse' in m:return source(m['reuse'])
 p=ROOT/m['source']
 revised=p.with_name(p.stem+'-v2.png')
 if revised.exists():p=revised
 if not p.exists():return None
 im=Image.open(p).convert('RGBA')
 if m['layout']=='grid':
  w,h=im.size;c,r=m['columns'],m['rows'];x,y=m['column'],m['row']
  im=im.crop((round(x*w/c),round(y*h/r),round((x+1)*w/c),round((y+1)*h/r)))
  alpha=np.array(im.getchannel('A'));labels,n=ndimage.label(alpha>4)
  if n:
   counts=np.bincount(labels.ravel());counts[0]=0;largest=counts.max()
   border=set(np.concatenate([labels[0],labels[-1],labels[:,0],labels[:,-1]]))-{0}
   for label in border:
    if counts[label]<largest*.4:alpha[labels==label]=0
   im.putalpha(Image.fromarray(alpha))
 return im

def save(im,path):
 path=A/path;path.parent.mkdir(parents=True,exist_ok=True);im.save(path);return path

def canvas(size):
 return Image.new('RGBA',(size[0]*S,size[1]*S))
def box(d,xy,**kw):d.rounded_rectangle(tuple(round(v*S) for v in xy),**{k:(v*S if k in ('radius','width') else v) for k,v in kw.items()})
def line(d,xy,fill,width=3):d.line([(int(x*S),int(y*S)) for x,y in xy],fill=fill,width=width*S,joint='curve')
def down(im):
 out=im.resize((im.width//S,im.height//S),Image.Resampling.LANCZOS)
 a=out.getchannel('A');d=ImageDraw.Draw(a);d.rectangle((0,0,out.width-1,out.height-1),outline=0,width=1);out.putalpha(a)
 return out
def sheet(frames):
 out=Image.new('RGBA',(sum(f.width for f in frames),frames[0].height))
 for i,f in enumerate(frames):out.alpha_composite(f,(i*f.width,0))
 return out

def ui():
 cream='#FFF6DE';mint='#93CDB7';ink='#6D6559';pink='#EC9BAE'
 out={}
 buttons=[]
 for i in range(3):
  im=canvas((256,80));d=ImageDraw.Draw(im)
  box(d,(2,2,254,78),radius=16,fill=['#FFEACA','#FADDA0','#E2DFD4'][i],outline=[ink,'#D58D49','#B7B5AD'][i],width=2)
  box(d,(7,7,249,73),radius=12,outline=['#FFF9E6','#FFF6CF','#EEECE5'][i],width=2)
  if i==1:box(d,(11,11,245,69),radius=9,outline='#DCA551',width=1)
  buttons.append(down(im))
 out['ui_button']=(sheet(buttons),256,80,3,{'nineSlice':{'left':16,'right':16,'top':16,'bottom':16},'frameNames':['normal','selected','disabled']})
 for key,size,tab in [('ui_panel',(256,256),False),('ui_level_card',(256,384),True)]:
  im=canvas(size);d=ImageDraw.Draw(im);w,h=size
  box(d,(2,2,w-2,h-2),radius=22,fill=cream,outline=mint,width=3)
  box(d,(8,8,w-8,h-8),radius=18,outline='#E2E8CC',width=1)
  if tab:box(d,(26,8,w-26,23),radius=6,fill='#D1E8CE')
  out[key]=(down(im),w,h,1,{'nineSlice':{'left':24,'right':24,'top':24,'bottom':24}})
 for key,size,color in [('ui_hp_frame',(320,40),pink),('ui_xp_frame',(320,24),mint)]:
  im=canvas(size);d=ImageDraw.Draw(im);w,h=size
  box(d,(h/2,3,w-2,h-3),radius=(h-6)//2,fill='#FFF8E7',outline=color,width=2)
  if key=='ui_hp_frame':
   motif=source('ui_hp_heart')
   if motif:im.alpha_composite(fitted(motif,(h*S,h*S),4*S),(0,0))
  else:box(d,(2,2,h-2,h-2),radius=4,fill=mint,outline=ink,width=1)
  out[key]=(down(im),w,h,1,{'fillRect':[h,6,w-h-8,h-12]})
 im=canvas((64,64));d=ImageDraw.Draw(im)
 for x in [18,38]:box(d,(x,13,x+8,51),radius=4,fill=ink)
 out['ui_pause_icon']=(down(im),64,64,1,{})
 frames=[]
 for i in range(3):
  im=canvas((64,64));d=ImageDraw.Draw(im)
  if i==0:
   d.arc((13*S,13*S,51*S,51*S),35,325,fill=ink,width=5*S)
   line(d,[(43,9),(53,14),(47,24)],ink,5)
  elif i==1:
   line(d,[(16,15),(34,32),(16,49)],ink,5);line(d,[(39,15),(39,49)],ink,5)
  else:
   box(d,(14,21,50,51),radius=6,fill='#EBD0AC',outline=ink,width=3)
   box(d,(11,13,53,24),radius=4,fill='#F5E3C7',outline=ink,width=3)
   box(d,(28,21,36,40),radius=3,fill=pink,outline=ink,width=1)
  frames.append(down(im))
 out['ui_choice_actions']=(sheet(frames),64,64,3,{'frameNames':['reroll','skip','seal']})
 frames=[]
 for i in range(2):
  im=canvas((128,128));d=ImageDraw.Draw(im)
  if i==0:d.ellipse((5*S,5*S,123*S,123*S),fill=(147,205,183,20),outline=(109,169,146,160),width=3*S)
  else:d.ellipse((42*S,42*S,86*S,86*S),fill=(255,246,222,210),outline=(109,169,146,170),width=2*S)
  frames.append(down(im))
 out['ui_joystick']=(sheet(frames),128,128,2,{'frameNames':['ring','handle']})
 frames=[]
 for k in ['ui_result_success','ui_result_finish']:
  v=source(k)
  if v is not None:frames.append(fitted(v,(256,192),12))
 if len(frames)==2:out['ui_result']=(sheet(frames),256,192,2,{'frameNames':['success','finish']})
 v=source('ui_title_decoration')
 if v is not None:
  im=canvas((768,256));d=ImageDraw.Draw(im)
  box(d,(18,29,750,227),radius=60,fill=cream,outline=mint,width=5)
  box(d,(28,39,740,217),radius=53,outline='#F2D6A6',width=2)
  im=down(im);motif=fitted(v,(160,160),8);im.alpha_composite(motif,(7,49));im.alpha_composite(ImageOps.mirror(motif),(601,49))
  out['ui_title_logo']=(im,768,256,1,{'textSafeRect':[174,54,420,148]})
 for k,size in [('ui_recommend_badge',(128,48)),('ui_lock',(64,64))]:
  v=source(k)
  if v is not None:out[k]=(fitted(v,size,3),*size,1,{})
 return out

def warning_sprite(key):
 size=(256,64) if key=='danger_arrow' else (128,128)
 im=canvas(size);d=ImageDraw.Draw(im);gold=(221,170,57,235);core=(255,246,216,255)
 if key=='danger_arrow':
  for x in range(16,200,24):line(d,[(x,32),(x+12,32)],gold,5)
  line(d,[(190,12),(220,32),(190,52)],gold,5)
 elif key=='elite_ring':
  for i in range(20):
   a=i*math.tau/20;x=64+54*math.cos(a);y=64+54*math.sin(a)
   d.ellipse(((x-2)*S,(y-2)*S,(x+2)*S,(y+2)*S),fill=gold)
  for x,y in [(64,8),(64,120)]:
   d.polygon([(x*S,(y-5)*S),((x+2)*S,(y-2)*S),((x+5)*S,y*S),((x+2)*S,(y+2)*S),(x*S,(y+5)*S),((x-2)*S,(y+2)*S),((x-5)*S,y*S),((x-2)*S,(y-2)*S)],fill=gold)
 else:
  for a in range(-30,31,12):
   x=64+52*math.cos(math.radians(a));y=64+52*math.sin(math.radians(a))
   d.ellipse(((x-3)*S,(y-3)*S,(x+3)*S,(y+3)*S),fill=gold)
 return down(im)

def seamless(im):
 # Mirror the generated quadrant to guarantee identical pixel samples on opposite edges.
 im=ImageEnhance.Color(im.convert('RGB')).enhance(.60)
 im=ImageEnhance.Contrast(im).enhance(.55)
 q=im.resize((128,128),Image.Resampling.LANCZOS)
 out=Image.new('RGB',(256,256));out.paste(q,(0,0));out.paste(ImageOps.mirror(q),(128,0));out.paste(ImageOps.flip(q),(0,128));out.paste(ImageOps.flip(ImageOps.mirror(q)),(128,128));return out.convert('RGBA')

def target(r):
 k=r['id'];kind=r['kind']
 if kind=='character_pose':
  _,c,pose=k.split('_');return f'characters/{c}/{"sprite" if pose=="base" else pose}.png'
 if kind=='portrait':return f'characters/{k[9:]}/portrait.png'
 if kind=='enemy':return f'enemies/{k}.png'
 if kind=='boss':return f'bosses/{k}.png'
 if kind=='projectile':return f'projectiles/{k}.png'
 if kind=='effect':return f'effects/{k}.png'
 if kind=='icon':return f'icons/{"passives" if k.startswith(("icon_passive_","icon_upgrade_")) else "weapons"}/{k}.png'
 if kind=='pickup':return f'pickups/{k}.png'
 if kind=='ui':return f'ui/{k}.png'
 if kind=='tile':return f'{"tiles" if k.startswith("tile_") else "props"}/{k}.png'
 if kind in ('bgm','sfx'):return f'audio/{kind}/{k}.ogg'
 raise ValueError(k)

def finalize(priority):
 prev=json.loads((A/'manifest.json').read_text()) if (A/'manifest.json').exists() else []
 manifest={r['key']:r for r in prev};uis=ui();missing=[]
 for r in ROWS:
  if r['priority']!=priority:continue
  key=r['id'];path=target(r);kind=r['kind'];extras={};frames=1;fw=fh=None
  if kind in ('bgm','sfx'):
   if not (A/path).exists():missing.append(key);continue
   manifest[key]={'key':key,'path':'/assets/'+path,'type':'audio','usage':r['usage']};continue
  if kind=='character_pose' and key.endswith('_base'):
   im=Image.open(A/path).convert('RGBA');extras={'scale':72/256,'pivot':[.5,.5]}
  elif kind=='portrait':
   c=key[9:];im=Image.open(A/f'characters/{c}/base.png').convert('RGBA')
   # Preserve full ears, wings and costume on this square selection portrait.
   im=fitted(im,(256,256),8);save(im,path)
  elif kind=='ui':
   if key not in uis:missing.append(key);continue
   im,fw,fh,frames,extras=uis[key];save(im,path)
  elif key in ('elite_ring','danger_arrow','danger_ring'):
   im=warning_sprite(key);save(im,path)
   extras={'pivot':[.5,.5]}
  elif key=='pickup_chest':
   a,b=source('pickup_chest_closed'),source('pickup_chest_open')
   if a is None or b is None:missing.append(key);continue
   im=sheet([fitted(a,(128,128),8),fitted(b,(128,128),8)]);fw=fh=128;frames=2;extras={'frameNames':['closed','open']};save(im,path)
  else:
   im=source(key)
   if im is None:missing.append(key);continue
   if kind in ('enemy','boss','character_pose'):
    alpha=np.array(im.getchannel('A'));labels,n=ndimage.label(alpha>4)
    if n:
     counts=np.bincount(labels.ravel());counts[0]=0;keep=labels==counts.argmax()
     # Remove detached opaque API corner debris; preserve all attached antialiasing.
     keep=ndimage.binary_dilation(keep,iterations=2)
     im.putalpha(Image.fromarray(np.where(keep,alpha,0).astype('uint8')))
   if key.startswith('tile_'):im=seamless(im)
   elif kind=='character_pose':
    c=key.split('_')[1];size=Image.open(A/f'characters/{c}/sprite.png').size
    im=fitted(im,size,4);extras={'scale':72/256,'pivot':[.5,.5],'animation':'single-pose; same canvas as sprite'}
   else:
    size=(512,512) if kind=='boss' else (256,256)
    if kind=='icon':size=(128,128)
    elif kind=='pickup':size=(64,64)
    elif kind=='projectile':size=(64,64) if key=='boss_ring_projectile' else (128,128)
    elif key in ('fx_hit','fx_heal'):size=(64,64)
    elif key in ('elite_ring','danger_ring','fx_pop','fx_magnet'):size=(128,128)
    elif key=='danger_arrow':size=(256,64)
    im=fitted(im,size,6 if size[0]>128 else 3)
    if key in ('weapon_puddle','weapon_blanket','weapon_pudding','evolution_acorn_picnic','evolution_bubble_cuddle','evolution_bamboo_playground'):
     alpha=np.array(im.getchannel('A'));solid=ndimage.binary_fill_holes(alpha>12);inner=ndimage.binary_erosion(solid,iterations=8)
     im.putalpha(Image.fromarray(np.where(inner,np.minimum(alpha,51),alpha).astype('uint8')))
    if kind=='icon' and key.startswith('icon_evolution_'):
     # Tiny flower outline identifies evolved equipment independently of hue.
     d=ImageDraw.Draw(im)
     for a in range(5):
      x=13+7*math.cos(a*math.tau/5);y=13+7*math.sin(a*math.tau/5)
      d.ellipse((x-4,y-4,x+4,y+4),fill='#F9B5C6',outline='#A87087')
     d.ellipse((10,10,16,16),fill='#FFF3CB')
    if kind in ('enemy','boss'):extras={'scale':(180 if kind=='boss' else 56)/size[1],'pivot':[.5,.5]}
    if kind=='effect' and key in ('fx_pop','fx_levelup','fx_evolve'):extras={'animation':'1-frame + Phaser scale/alpha tween; explicitly permitted fallback'}
   save(im,path)
  entry={'key':key,'path':'/assets/'+path,'type':'spritesheet' if frames>1 else 'image','usage':r['usage'],**extras}
  if frames>1:entry.update(frameWidth=fw,frameHeight=fh,frames=frames)
  manifest[key]=entry
 for stem in ('sfx_block','sfx_combo'):
  for tone in ('low','mid','high'):
   key=stem+'_'+tone;path=f'audio/sfx/{key}.ogg'
   if (A/path).exists():manifest[key]={'key':key,'path':'/assets/'+path,'type':'audio','usage':stem+' '+tone+' pitch variant'}
 (A/'manifest.json').write_text(json.dumps(list(manifest.values()),ensure_ascii=False,indent=2)+'\n')
 audit=[]
 for r in ROWS:
  e=manifest.get(r['id']);audit.append({'key':r['id'],'priority':r['priority'],'kind':r['kind'],'status':'ready' if e else 'pending','path':e['path'] if e else None})
 (DATA/'delivery-audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n')
 preview(priority,list(manifest.values()))
 print(priority,'manifest entries',len(manifest),'missing',missing)
 return missing

def preview(priority,entries):
 selected=[e for e in entries if next((r['priority'] for r in ROWS if r['id']==e['key']),None)==priority and e['type']!='audio']
 cols=8;cellw,cellh=150,150
 for page in range(math.ceil(len(selected)/64)):
  es=selected[page*64:(page+1)*64];im=Image.new('RGB',(cols*cellw,math.ceil(len(es)/cols)*cellh),'#F3EFE6');d=ImageDraw.Draw(im)
  for i,e in enumerate(es):
   p=ROOT/'public'/e['path'].lstrip('/');v=Image.open(p).convert('RGBA')
   if e['type']=='spritesheet':v=v.crop((0,0,e['frameWidth'],e['frameHeight']))
   v.thumbnail((112,112),Image.Resampling.LANCZOS);x=(i%cols)*cellw;y=(i//cols)*cellh
   im.paste(v,(x+(cellw-v.width)//2,y+3+(112-v.height)//2),v)
   label=e['key'];d.text((x+4,y+117),label[:24],fill='#514C47');d.text((x+4,y+130),label[24:],fill='#514C47')
  im.save(ROOT/f'docs/art/preview-{priority.lower()}-{page+1}.png')
 for k in ['tile_meadow','tile_path']:
  e=next((e for e in entries if e['key']==k),None)
  if e:
   v=Image.open(ROOT/'public'/e['path'].lstrip('/'));im=Image.new('RGB',(768,768))
   for y in range(3):
    for x in range(3):im.paste(v,(x*256,y*256))
   im.save(ROOT/f'docs/art/preview-{k}-repeat.png')

if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('priority',choices=['P0','P1','P2']);a=p.parse_args();finalize(a.priority)
