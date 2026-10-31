# 이동 시트 정합성 검사: 칸 테두리에 닿는 불투명 픽셀(잘림), 흰 박스, 프레임별 불투명 높이 편차를 측정하고 시트 개요 PNG를 만든다.
import json, sys
from pathlib import Path
from PIL import Image
root = Path(sys.argv[1]); out = Path(sys.argv[2])
meta = json.load(open(root/'public/assets/anim/anim.json'))
res = {}
for id_, m in sorted(meta.items()):
    im = Image.open(root/'public'/m['file']).convert('RGBA')
    fw, fh, n, cols = m['frameWidth'], m['frameHeight'], m['frames'], m['columns']
    rows = -(-n//cols)
    info = dict(size=im.size, expected=(fw*cols, fh*rows), frames=[])
    for i in range(n):
        x, y = i % cols*fw, i//cols*fh
        cell = im.crop((x, y, x+fw, y+fh)); a = cell.getchannel('A'); px = a.load()
        bbox = a.point(lambda v: 255 if v > 16 else 0).getbbox()
        # border contact
        edge = dict(top=any(px[c, 0] > 16 for c in range(fw)), bottom=any(px[c, fh-1] > 16 for c in range(fw)),
                    left=any(px[0, r] > 16 for r in range(fh)), right=any(px[fw-1, r] > 16 for r in range(fh)))
        corners = [cell.getpixel(p) for p in [(0, 0), (fw-1, 0), (0, fh-1), (fw-1, fh-1)]]
        opaque_corner = any(c[3] > 16 for c in corners)
        # fraction of opaque pixels that are near-white (white-box detection)
        data = list(cell.getdata()); op = [d for d in data if d[3] > 16]
        white = sum(1 for d in op if d[0] > 245 and d[1] > 245 and d[2] > 245)/max(1, len(op))
        fill = len(op)/(fw*fh)
        info['frames'].append(dict(i=i, bbox=bbox, h=(bbox[3]-bbox[1]) if bbox else 0, w=(bbox[2]-bbox[0]) if bbox else 0, edge=[k for k, v in edge.items() if v], opaqueCorner=opaque_corner, white=round(white, 3), fill=round(fill, 3)))
    hs = [f['h'] for f in info['frames']]
    info['hMin'], info['hMax'] = min(hs), max(hs); info['hSpread'] = round((max(hs)-min(hs))/max(hs), 3)
    info['edgeFrames'] = [f['i'] for f in info['frames'] if f['edge']]
    info['cornerFrames'] = [f['i'] for f in info['frames'] if f['opaqueCorner']]
    info['maxWhite'] = max(f['white'] for f in info['frames']); info['minFill'] = min(f['fill'] for f in info['frames'])
    res[id_] = info
    # contact sheet
    sheet = Image.new('RGBA', im.size, (60, 90, 100, 255)); sheet.alpha_composite(im)
    sheet.save(out/f'sheet-{id_}.png')
    # per-frame filmstrip of 16 in one row at height 120
    scale = 120/fh; strip = Image.new('RGBA', (int(fw*scale)*n, 120), (60, 90, 100, 255))
    for i in range(n):
        x, y = i % cols*fw, i//cols*fh; c = im.crop((x, y, x+fw, y+fh)).resize((int(fw*scale), 120), Image.LANCZOS)
        strip.alpha_composite(c, (int(fw*scale)*i, 0))
    strip.save(out/f'strip-{id_}.png')
json.dump(res, open(out/'sheets.json', 'w'), indent=1, default=list)
print(f"{'id':16}{'size ok':8}{'hMin':>5}{'hMax':>5}{'spread':>8} edgeFrames cornerFrames maxWhite minFill")
for k, v in res.items():
    print(f"{k:16}{str(tuple(v['size'])==tuple(v['expected'])):8}{v['hMin']:5}{v['hMax']:5}{v['hSpread']:8} {v['edgeFrames']} {v['cornerFrames']} {v['maxWhite']} {v['minFill']}")
