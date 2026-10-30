#!/usr/bin/env python3
"""Build reproducible phase-3 batches from the read-only design request table."""
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
ROWS=json.loads((ROOT/'art-src/phase3/requests.json').read_text())
STYLE=('Hand-drawn 2D Korean casual puzzle game illustration, matte soft airbrush gradients, '
 'thin darker local-color outlines, rounded friendly shapes, top-left light. No 3D, plastic, '
 'photorealism, blood, wounds, blades, text, labels, letters, watermark, ground shadow. ')
INDEX={}
def batch(name,jobs):
 p=ROOT/f'tools/jobs/phase3-{name}.json'
 p.write_text(json.dumps({'defaults':{'model':'sunburst','quality':'high','size':'1024x1024','transparent':True,'style':False},'jobs':jobs},ensure_ascii=False,indent=2)+'\n')
def single(r,refs=None):
 key=r['id']; target=f'art-src/phase3/{key}.png'
 prompt=STYLE+' One isolated centered fully visible subject with 14 percent transparent margin. '+r['description']
 if r['kind'] in ('enemy','boss'):
  prompt+=' Front or slight three-quarter view, entire animal, cute simple face; no ring or halo (elite ring is a separate overlay). Reference images define painting style only, create the specified new species.'
 elif r['kind'] in ('effect','projectile'):
  prompt+=' Game sprite, readable at 32 pixels. White/cream core and colored rim for tinting. No background scenery. For circular areas use only 20 percent opacity inside, stronger outer rim; exact center is the attack center. Create ONE reusable motif, not an entire attack sequence.'
 if key=='danger_ring':prompt+=' Draw just one short curved dotted arc segment, not a whole ring; programmer repeats it leaving a 100 degree gap.'
 job={'mode':'edit' if refs else 'generate','prompt':prompt,'output':target}
 if refs:job['references']=refs
 INDEX[key]={'source':target,'layout':'single'}
 return job
def sheet(name,rows,cols=3,lines=2):
 target=f'art-src/phase3/{name}.png'
 prompt=STYLE+f' Transparent production sprite sheet, EXACT {cols} columns by {lines} rows equal cells. '
 prompt+='Each object is isolated INSIDE THE MIDDLE 65 percent of its cell, large clear transparent gutters. No visible grid, frames, labels, shadows, or backgrounds. Consistent scale and line weight across all cells. '
 for i,r in enumerate(rows):
  prompt+=f'Cell row {i//cols+1} column {i%cols+1}: '+r['description']+'. '
  INDEX[r['id']]={'source':target,'layout':'grid','column':i%cols,'row':i//cols,'columns':cols,'rows':lines}
 for i in range(len(rows),cols*lines):prompt+=f'Cell row {i//cols+1} column {i%cols+1}: EMPTY transparent. '
 return {'mode':'generate','prompt':prompt,'output':target}
def row(key,desc):return {'id':key,'description':desc}
p0=[]
for r in ROWS:
 if r['priority']!='P0':continue
 k=r['kind'];key=r['id']
 if k in ('enemy','boss'):
  refs=['art-src/phase3/raccoon.png','art-src/phase3/mole.png']
  if key in ('raccoon','mole'):INDEX[key]={'source':f'art-src/phase3/{key}.png','layout':'single'}
  else:p0.append(single(r,refs))
 elif k in ('projectile','effect') and not key.startswith('fx_'):
  p0.append(single(r))
# Basic weapon icons reuse their opaque motif; evolution icons receive a separate flower surround during finalization.
for r in ROWS:
 if r['id'].startswith(('icon_weapon_','icon_evolution_')):
  INDEX[r['id']]={'reuse':r['id'][5:]}
passives=[r for r in ROWS if r['id'].startswith('icon_passive_')]
fx=[r for r in ROWS if r['id'].startswith('fx_')]
pickups=[r for r in ROWS if r['kind']=='pickup' and r['id']!='pickup_chest']
pickups.extend([row('pickup_chest_closed','Cream gift box, pink flower latch, CLOSED lid'),row('pickup_chest_open','Same cream gift box pink flower latch, OPEN lid, no burst or floating objects')])
uicons=[row('ui_recommend_badge','Tiny pink flower with green check mark, no text'),row('ui_lock','Rounded flower padlock'),row('ui_result_success','Pastel flower wreath, empty center, success picnic'),row('ui_result_finish','Round warm tea cup with small leaf, cozy end of picnic'),row('ui_title_decoration','Rounded pink flower and mint blue toy blocks arranged in a small cluster, no text'),row('ui_hp_heart','Small pink puffy heart')]
for name,items in [('passives',passives),('feedback',fx),('pickups',pickups),('ui-motifs',uicons)]:
 for i in range(0,len(items),6):p0.append(sheet(f'{name}-{i//6+1}',items[i:i+6]))
meadow=next(r for r in ROWS if r['id']=='tile_meadow')
j=single(meadow);j['transparent']=False;j['prompt']=STYLE+' Flat top-down seamless square meadow floor texture. Desaturated pale sage mint grass, very low contrast, sparse soft broad blades. No objects, flowers, paths, shadows, border, vignette or perspective. Even lighting to all edges.';p0.append(j)
batch('p0',p0)
p1=[]
up=[r for r in ROWS if r['id'].startswith('icon_upgrade_')]
for i in range(0,len(up),6):p1.append(sheet(f'upgrades-{i//6+1}',up[i:i+6]))
for r in ROWS:
 if r['id'].startswith('deco_'):p1.append(single(r))
 if r['id']=='tile_path':
  j=single(r);j['transparent']=False;j['prompt']=STYLE+' Flat top-down seamless pale cream soil and sage grass texture. Low contrast, no boundary, path edge, objects, border, vignette, shadows or perspective. Even lighting across square.';p1.append(j)
batch('p1',p1)
p2=[]
for r in ROWS:
 if r['priority']!='P2':continue
 c=r['id'].split('_')[1]
 j=single(r,[f'art-src/characters/{c}/base_full.png'])
 j['prompt']=STYLE+' Reference is identity lock: preserve exact species, colors, face markings, clothes, ears, tail, proportions. Same frontal view and body-center pivot as reference. Change ONLY expression and arms/wings: '+r['description']+'. Full body, generous margin, no new accessories. '
 if c=='ari':j['prompt']+='Unified round flying yellow chick body, BOTH orange cheeks have light w marking, tiny wings, absolutely NO legs, feet, shoes, lower body, hat, hood, scarf. '
 p2.append(j)
batch('p2',p2)
(ROOT/'art-src/phase3/source-map.json').write_text(json.dumps(INDEX,ensure_ascii=False,indent=2)+'\n')
print('Prepared jobs:',len(p0),'P0,',len(p1),'P1,',len(p2),'P2; plus 2 seeds')
