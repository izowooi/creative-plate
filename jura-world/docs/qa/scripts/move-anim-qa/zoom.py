# usage: python3 -I zoom.py <rawdir> <out.png> <mode> <crop> id,id,...
# 캐릭터별 한 행: 이동 8장 + 정지 4장을 중앙 crop(raw 픽셀)으로 확대 없이 이어 붙인다(원본 해상도 판정용).
import sys
from pathlib import Path
from PIL import Image
raw, out, mode, crop, ids = Path(sys.argv[1]), sys.argv[2], sys.argv[3], int(sys.argv[4]), sys.argv[5].split(',')
names = lambda i: [f'{mode}-{i}-moveR-{k:02d}.png' for k in range(8)]+[f'{mode}-{i}-stop-{k:02d}.png' for k in range(4)]
img = Image.new('RGB', (crop*12, crop*len(ids)), (23, 47, 53))
for r, i in enumerate(ids):
    for c, n in enumerate(names(i)):
        p = raw/n
        if not p.exists(): continue
        im = Image.open(p).convert('RGB'); w, h = im.size; cx, cy = w//2, h//2
        img.paste(im.crop((cx-crop//2, cy-crop//2, cx+crop//2, cy+crop//2)), (c*crop, r*crop))
img.save(out); print(out, img.size)
