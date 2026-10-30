#!/usr/bin/env python3
"""Reproduce phase-1 bases without generation; references/ remains read-only."""
import argparse
import json
from pathlib import Path
import shutil

from PIL import Image
from postprocess import pad, trim, resize

ROOT = Path(__file__).resolve().parents[1]
SELECTION = {
    'anni': ('anni-rabbit', 'sunburst'),
    'mongi': ('mongi-monkey', 'flare'),
    'blue': ('blue-dog', 'flare'),
    'mickey': ('mickey-mouse', 'flare'),
    'ari': (None, None),
    'lucy': ('lucy-cat', 'flare'),
    'mao': ('mao-panda', 'flare'),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--force', action='store_true')
    args = parser.parse_args()
    records = []
    for char, (folder, version) in SELECTION.items():
        source = ROOT / (f'references/_generated/v2/{folder}__{version}.png' if folder else
                         'art-src/characters/ari/candidates/ari-03.png')
        full = ROOT / f'art-src/characters/{char}/base_full.png'
        base = ROOT / f'public/assets/characters/{char}/base.png'
        runtime = base.with_name('sprite.png')
        with Image.open(source) as original:
            cropped = trim(original, alpha_threshold=4)
            master = resize(cropped, max_size=512)
            game = pad(resize(cropped, height=256), padding=4)
            record = {'id': char, 'source': str(source.relative_to(ROOT)),
                      'model': 'gpt-image-2.5-' + (version or 'sunburst'),
                      'original_size': list(original.size), 'alpha_threshold': 4,
                      'base_size': list(master.size), 'sprite_size': list(game.size),
                      'content_height': 256}
        for dst, image in [(full, None), (base, master), (runtime, game)]:
            if dst.exists() and not args.force:
                print('skip', dst.relative_to(ROOT))
                continue
            dst.parent.mkdir(parents=True, exist_ok=True)
            if image is None:
                shutil.copyfile(source, dst)
            else:
                image.save(dst)
            print('ok', dst.relative_to(ROOT))
        records.append(record)
    manifest = ROOT / 'art-src/characters/selection.json'
    if not manifest.exists() or args.force:
        manifest.write_text(json.dumps(records, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    main()
