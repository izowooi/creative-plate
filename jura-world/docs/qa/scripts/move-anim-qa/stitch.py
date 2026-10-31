# usage: python3 -I stitch.py <rawdir> <outdir> <mode> <id> [phases...]
# 연속 캡처를 한 장으로 이어 붙인다. 위 행: moveR 8장, 아래 행: stop 4장 + moveL 4장. 칸 위에 단계와 프레임 번호 표기.
import sys, json
from pathlib import Path
from PIL import Image, ImageDraw
raw, out, mode, id_ = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3], sys.argv[4]
cell = int(sys.argv[5]) if len(sys.argv) > 5 else 220
def row(names, label_info):
    ims = []
    for n in names:
        p = raw/n
        if p.exists():
            im = Image.open(p).convert('RGB'); im = im.resize((cell, cell), Image.LANCZOS)
            d = ImageDraw.Draw(im); d.text((3, 2), label_info.get(n, ''), fill=(255, 255, 0)); ims.append(im)
    return ims
data = json.load(open(Path(sys.argv[0]).parents[2]/'data/move-anim-qa'/f'players-{mode}.json'))['characters'][id_]
lab = {}
for ph in ['moveR', 'stop', 'moveL']:
    for r in data[ph]:
        lab[f'{mode}-{id_}-{ph}-{r["i"]:02d}.png'] = f'{ph[:5]}{r["i"]} f{r["frame"]} h{r["h"]}'
r1 = row([f'{mode}-{id_}-moveR-{i:02d}.png' for i in range(8)], lab)
r2 = row([f'{mode}-{id_}-stop-{i:02d}.png' for i in range(4)]+[f'{mode}-{id_}-moveL-{i:02d}.png' for i in range(4)], lab)
W = cell*8; img = Image.new('RGB', (W, cell*2), (23, 47, 53))
for i, im in enumerate(r1): img.paste(im, (i*cell, 0))
for i, im in enumerate(r2): img.paste(im, (i*cell, cell))
img.save(out/f'players-{mode}-{id_}.png'); print(out/f'players-{mode}-{id_}.png', img.size)
