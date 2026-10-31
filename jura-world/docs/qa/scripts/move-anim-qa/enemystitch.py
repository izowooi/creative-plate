import sys
from pathlib import Path
from PIL import Image
raw=Path('/tmp/anim-qa-raw');mode=sys.argv[1];ids=sys.argv[3].split(',');out=sys.argv[2];crop=int(sys.argv[4])
img=Image.new('RGB',(crop*8,crop*len(ids)),(23,47,53))
for r,i in enumerate(ids):
    for k in range(8):
        p=raw/f'{mode}-enemy-{i}-{k:02d}.png'
        if not p.exists():continue
        im=Image.open(p).convert('RGB');w,h=im.size;cx,cy=w//2,h//2
        img.paste(im.crop((cx-crop//2,cy-crop//2,cx+crop//2,cy+crop//2)),(k*crop,r*crop))
img.save(out);print(out,img.size)
