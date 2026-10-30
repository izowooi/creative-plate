#!/usr/bin/env python3
"""Audio revision candidates; reuse the existing private-response CLI wrapper.

No service identifiers, account data, or media URLs are persisted. WAVs are ignored.
The ledger reserves each quoted cost before submission; never retries paid jobs.
"""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import threading

import requests
from phase3_audio import command

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'art-src/audio-fix'
LEDGER = OUT / 'ledger.json'
LOCK = threading.Lock()
LIMIT = 30.0
COMMON = ' Cute bright toy-like cartoon. No noise, no glass, no metal scraping, no voice, no background.'
EVENTS = {
    'sfx_clear': ('Happy major-key toy piano bell victory fanfare, 2.5s.', 'Joyful major-key marimba bell celebration jingle, 2.5s.', 'Cheerful toy trumpet and soft bell victory melody, 2.5s.'),
    'sfx_evolve': ('Sparkling rising musical glissando ending in a warm bell chord, 1.2s.', 'Magical ascending toy harp scale then sweet chime, 1.2s.', 'Rising celesta arpeggio and sparkling bell flourish, 1.2s.'),
    'sfx_magnet': ('Smooth sine slide whistle swooping upward then down, pyoong-woom, 0.5s.', 'Soft round cartoon slide whistle suction, pyoong-woom, 0.5s.', 'Gentle rounded musical suction whistle glide, 0.5s.'),
    'sfx_unlock': ('Happy ascending three-note toy bell chime, ti-ri-ring, 0.9s.', 'Cheerful rising celesta bell reward jingle, ti-ri-ring, 0.9s.', 'Bouncy major-key toy piano chime, ti-ri-ring, 0.9s.'),
    'sfx_combo': ('One clean pitched marimba note with soft bell shimmer, C5, 0.4s.', 'One warm pitched toy marimba bell plink, C5, 0.4s.', 'One clear rounded marimba celesta note, C5, 0.4s.'),
    'sfx_coin': ('One pure high bell musical di-ling coin pickup chime, 0.25s.', 'One sweet pitched celesta di-ling reward chime, 0.25s.', 'One clean soft musical bell ting, 0.25s.'),
    'sfx_button': ('One soft rounded rubber toy tok click, 0.1s.', 'One gentle wooden toy button tok, 0.1s.', 'One short soft rubber pluck click, 0.1s.'),
    'sfx_bomb': ('One rounded cartoon poom with a soft low drum bounce, 0.45s.', 'One bouncy cartoon balloon poom, gentle low pitch, 0.45s.', 'One playful soft toy drum poof, not a real explosion, 0.45s.'),
}


def save(rows):
    tmp = LEDGER.with_suffix('.tmp')
    tmp.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + '\n')
    tmp.replace(LEDGER)


def generate(row):
    with LOCK:
        rows = json.loads(LEDGER.read_text())
        current = next(x for x in rows if x['candidate'] == row['candidate'])
        if current['status'] != 'planned':
            print('skip', row['candidate'], current['status'], flush=True)
            return
        current['status'] = 'submitted'
        save(rows)
    try:
        result = command(['generate', 'create', 'seed_audio', '--prompt', row['prompt'],
                          '--sample_rate', '48000', '--format', 'wav', '--wait',
                          '--wait-timeout', '20m'])
        job = result[0] if isinstance(result, list) else result
        url = job.get('result_url')
        if not url:
            raise RuntimeError('No result')
        response = requests.get(url, timeout=180)
        response.raise_for_status()
        (OUT / 'candidates' / (row['candidate'] + '.wav')).write_bytes(response.content)
        status = 'downloaded'
    except Exception:
        status = 'failed; no automatic retry'
    with LOCK:
        rows = json.loads(LEDGER.read_text())
        next(x for x in rows if x['candidate'] == row['candidate'])['status'] = status
        save(rows)
    print(status, row['candidate'], 'reserved credits', row['reservedCredits'], flush=True)


def main():
    (OUT / 'candidates').mkdir(parents=True, exist_ok=True)
    if not LEDGER.exists():
        rows = []
        for key, variants in EVENTS.items():
            for index, text in enumerate(variants):
                prompt = text + COMMON
                quote = command(['generate', 'cost', 'seed_audio', '--prompt', prompt,
                                 '--sample_rate', '48000', '--format', 'wav'])
                rows.append({'key': key, 'candidate': f'{key}-{index + 1}',
                             'prompt': prompt, 'reservedCredits': float(quote['credits']),
                             'status': 'planned'})
        total = sum(x['reservedCredits'] for x in rows)
        if total > LIMIT:
            raise RuntimeError(f'Quoted total {total:.2f} exceeds {LIMIT}; nothing submitted')
        save(rows)
        print('Quoted full batch credits', round(total, 2), flush=True)
    rows = json.loads(LEDGER.read_text())
    assert sum(x['reservedCredits'] for x in rows) <= LIMIT
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(generate, rows))


if __name__ == '__main__':
    main()
