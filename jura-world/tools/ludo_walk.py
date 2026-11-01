"""Ludo MCP(animateSprite)로 정지 스프라이트를 걷기·날갯짓 스프라이트 시트로 만든다.

Usage: python3 -I tools/ludo_walk.py [id ...]   (인자 없으면 전체)
- 키는 .env.local의 LUDO_KEY에서 읽기만 한다(출력·기록 금지).
- 원본(webp 시트, gif, job.json)은 $LUDO_RAW_DIR(기본: /tmp/ludo-raw)에 둔다. 커밋하지 않는다.
- 결과: public/assets/anim/<id>_move.webp (모든 프레임의 합집합 영역으로 잘라 같은 칸 크기로 다시 배열)
        public/assets/anim/anim.json (칸 크기, 프레임 수, 열 수, 원본 이미지의 바라보는 방향)
"""
import base64, json, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ASSETS = os.path.join(ROOT, 'public', 'assets')
OUT = os.path.join(ASSETS, 'anim')
RAW = os.environ.get('LUDO_RAW_DIR', '/tmp/ludo-raw')
URL = 'https://mcp.ludo.ai/mcp'

WALK = 'cheerful bouncy walking in place, legs stepping, facing the same direction'
TROT = 'cute trotting walk in place on four legs, facing the same direction'
HOVER = 'hovering in place, wings flapping, gentle bobbing, facing the same direction'
WADDLE = 'slow heavy waddling walk in place, facing the same direction'

# 정면을 보는 캐릭터는 rotateSprite(카메라 -45도)로 만든 3/4 측면 정지 이미지(side.png)에서 걷기를 만든다.
# id: (원본 경로, 동작 프롬프트, 원본이 바라보는 방향 right|left|front, 내보낼 스프라이트 크기)
TARGETS = {
    'anni': ('characters/anni/sprite.png', WALK, 'left', 192),
    'mongi': ('characters/mongi/side.png', WALK, 'left', 192),
    'blue': ('characters/blue/side.png', WALK, 'left', 192),
    'mickey': ('characters/mickey/side.png', WALK, 'left', 192),
    'lucy': ('characters/lucy/sprite.png', WALK, 'left', 192),
    'mao': ('characters/mao/sprite.png', WALK, 'left', 192),
    'ari': ('characters/ari/sprite.png', HOVER, 'front', 192),
    'hedgehog': ('enemies/hedgehog.png', WALK, 'left', 192),
    'mole': ('enemies/mole.png', WALK, 'front', 192),
    'otter': ('enemies/otter.png', WALK, 'left', 192),
    'raccoon': ('enemies/raccoon.png', WALK, 'left', 192),
    'squirrel': ('enemies/squirrel.png', WALK, 'left', 192),
    'boar': ('enemies/boar.png', TROT, 'left', 192),
    'lamb': ('enemies/lamb.png', TROT, 'left', 192),
    'bee': ('enemies/bee.png', HOVER, 'left', 192),
    'crow': ('enemies/crow.png', HOVER, 'left', 192),
    'elite_hedgehog': ('enemies/elite_hedgehog.png', WALK, 'left', 192),
    'elite_otter': ('enemies/elite_otter.png', WALK, 'left', 192),
    'elite_raccoon': ('enemies/elite_raccoon.png', WALK, 'left', 192),
    'boss_capybara': ('bosses/boss_capybara.png', WADDLE, 'left', 384),
}


def key():
    for line in open(os.path.join(ROOT, '.env.local')):
        if line.startswith('LUDO_KEY='):
            return line.split('=', 1)[1].strip()
    raise SystemExit('LUDO_KEY not found in .env.local')


class Mcp:
    def __init__(self):
        self.sid = None
        self.rpc('initialize', {'protocolVersion': '2025-06-18', 'capabilities': {}, 'clientInfo': {'name': 'jura-world', 'version': '1'}})
        self.post({'jsonrpc': '2.0', 'method': 'notifications/initialized'})

    def post(self, payload):
        headers = {'Authorization': 'ApiKey ' + key(), 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream'}
        if self.sid:
            headers['Mcp-Session-Id'] = self.sid
        res = urllib.request.urlopen(urllib.request.Request(URL, json.dumps(payload).encode(), headers), timeout=120)
        self.sid = res.headers.get('Mcp-Session-Id') or self.sid
        return res.read().decode()

    def rpc(self, method, params):
        text = self.post({'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params})
        if not text.lstrip().startswith('{'):
            text = [l[5:] for l in text.splitlines() if l.startswith('data:')][-1]
        return json.loads(text)

    def tool(self, name, args):
        body = self.rpc('tools/call', {'name': name, 'arguments': args})['result']['content'][0]['text']
        return json.loads(body[body.index('{'):])


def generate(tid):
    src, prompt, facing, size = TARGETS[tid]
    raw = os.path.join(RAW, tid)
    os.makedirs(raw, exist_ok=True)
    sheet_path = os.path.join(raw, 'sheet.webp')
    if not os.path.exists(sheet_path):
        image = 'data:image/png;base64,' + base64.b64encode(open(os.path.join(ASSETS, src), 'rb').read()).decode()
        m = Mcp()
        job = m.tool('animateSprite', {'requestBody': {
            'initial_image': image, 'motion_prompt': prompt, 'model': 'hydra', 'duration': 3, 'frames': 16,
            'frame_size': size, 'loop': True, 'gif': True, 'image_type': 'sprite', 'request_id': f'jura-move-v1-{tid}' if os.path.basename(src) == 'sprite.png' else f'jura-move-v2-{tid}'}})
        while job['status'] not in ('succeeded', 'failed', 'canceled'):
            job = m.tool('getApiJob', {'id': job['id'], 'wait': 55})
        json.dump(job, open(os.path.join(raw, 'job.json'), 'w'), indent=1)
        if job['status'] != 'succeeded':
            return tid, None, job.get('error')
        res = job['result'][0] if isinstance(job['result'], list) else job['result']
        urllib.request.urlretrieve(res['spritesheet_url'], sheet_path)
        if res.get('gif_url'):
            urllib.request.urlretrieve(res['gif_url'], os.path.join(raw, 'preview.gif'))
    job = json.load(open(os.path.join(raw, 'job.json')))
    res = job['result'][0] if isinstance(job['result'], list) else job['result']
    return tid, repack(tid, sheet_path, res, facing), None


def repack(tid, sheet_path, res, facing):
    sheet = Image.open(sheet_path).convert('RGBA')
    cols, rows, count = res['num_cols'], res['num_rows'], res['num_frames']
    cw, ch = sheet.width // cols, sheet.height // rows
    frames = [sheet.crop((i % cols * cw, i // cols * ch, i % cols * cw + cw, i // cols * ch + ch)) for i in range(count)]
    boxes = [f.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox() for f in frames]
    boxes = [b for b in boxes if b]
    x0, y0 = min(b[0] for b in boxes), min(b[1] for b in boxes)
    x1, y1 = max(b[2] for b in boxes), max(b[3] for b in boxes)
    fw, fh = x1 - x0 + 2, y1 - y0 + 2
    out_cols = min(count, 4)
    out = Image.new('RGBA', (fw * out_cols, fh * ((count + out_cols - 1) // out_cols)))
    for i, f in enumerate(frames):
        out.paste(f.crop((x0 - 1, y0 - 1, x1 + 1, y1 + 1)), (i % out_cols * fw, i // out_cols * fh))
    out.save(os.path.join(OUT, f'{tid}_move.webp'), quality=90, method=6)
    return {'file': f'assets/anim/{tid}_move.webp', 'frameWidth': fw, 'frameHeight': fh, 'frames': count,
            'columns': out_cols, 'facing': facing, 'kind': 'hover' if TARGETS[tid][1] == HOVER else 'walk'}


def main():
    ids = sys.argv[1:] or list(TARGETS)
    os.makedirs(OUT, exist_ok=True)
    manifest_path = os.path.join(OUT, 'anim.json')
    manifest = json.load(open(manifest_path)) if os.path.exists(manifest_path) else {}
    with ThreadPoolExecutor(5) as pool:
        for tid, entry, err in pool.map(generate, ids):
            print(tid, 'FAILED ' + json.dumps(err)[:300] if err else f"{entry['frames']}f {entry['frameWidth']}x{entry['frameHeight']}", flush=True)
            if entry:
                manifest[tid] = entry
    json.dump(dict(sorted(manifest.items())), open(manifest_path, 'w'), indent=1)


if __name__ == '__main__':
    main()
