#!/usr/bin/env python3
"""Deterministic RGBA trim/pad/resize and Phaser atlas or fixed-grid sheet export."""
import argparse
import json
import math
from pathlib import Path
import sys

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]


def positive(value):
    number = int(value)
    if number < 1:
        raise argparse.ArgumentTypeError('must be positive')
    return number


def trim(image, alpha_threshold=0):
    image = image.convert('RGBA')
    if not 0 <= alpha_threshold <= 254:
        raise ValueError('alpha threshold must be 0..254')
    alpha = image.getchannel('A')
    if alpha_threshold:
        image.putalpha(alpha.point(lambda value: value if value > alpha_threshold else 0))
    box = image.getchannel('A').getbbox()
    if box is None:
        raise ValueError('fully transparent image has no content')
    return image.crop(box)


def resize(image, height=256, max_size=None):
    scale = min(1.0, max_size / max(image.size)) if max_size else height / image.height
    return image.resize((max(1, round(image.width * scale)), max(1, round(image.height * scale))),
                        Image.Resampling.LANCZOS)


def pad(image, padding=0, square=False):
    width, height = image.width + 2 * padding, image.height + 2 * padding
    if square:
        width = height = max(width, height)
    canvas = Image.new('RGBA', (width, height))
    canvas.paste(image, ((width - image.width) // 2, (height - image.height) // 2))
    return canvas


def load(path):
    with Image.open(path) as image:
        return image.convert('RGBA')


def destination(path):
    path = Path(path).expanduser().resolve()
    if path.is_relative_to(ROOT / 'references'):
        raise ValueError('references/ is read-only')
    return path


def check_outputs(paths, inputs, force):
    resolved_inputs = {Path(p).resolve() for p in inputs}
    if len(set(paths)) != len(paths):
        raise ValueError('output paths must be distinct')
    for path in paths:
        if path in resolved_inputs:
            raise ValueError('cannot overwrite an input')
        if path.exists() and not force:
            raise ValueError(f'output exists: {path}; use --force')
    for path in paths:
        path.parent.mkdir(parents=True, exist_ok=True)


def make_sheet(images, names, height=256, columns=4, padding=2, do_trim=False, align='center'):
    if len(set(names)) != len(names):
        raise ValueError('frame basenames must be unique')
    # One shared scale preserves relative size throughout an animation.
    images = [trim(im) if do_trim else im for im in images]
    scale = height / max(im.height for im in images)
    images = [im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))),
                       Image.Resampling.LANCZOS) for im in images]
    width = max(im.width for im in images) + 2 * padding
    cell_height = height + 2 * padding
    columns = min(columns, len(images))
    rows = math.ceil(len(images) / columns)
    sheet = Image.new('RGBA', (width * columns, cell_height * rows))
    frames = {}
    for i, (im, name) in enumerate(zip(images, names)):
        x, y = (i % columns) * width, (i // columns) * cell_height
        ox = (width - im.width) // 2
        oy = cell_height - padding - im.height if align == 'bottom' else (cell_height - im.height) // 2
        sheet.paste(im, (x + ox, y + oy))
        frames[name] = {'frame': {'x': x, 'y': y, 'w': width, 'h': cell_height},
                        'rotated': False, 'trimmed': False,
                        'spriteSourceSize': {'x': 0, 'y': 0, 'w': width, 'h': cell_height},
                        'sourceSize': {'w': width, 'h': cell_height}}
    return sheet, frames, width, cell_height


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    image_parser = sub.add_parser('image', help='trim alpha then resize and optionally pad')
    image_parser.add_argument('input', type=Path)
    image_parser.add_argument('--output', type=Path, required=True)
    image_parser.add_argument('--no-trim', action='store_true')
    image_parser.add_argument('--square', action='store_true')
    image_parser.add_argument('--alpha-threshold', type=int, default=0,
                              help='zero alpha <= N before trimming (0..254); 4 removes generation dust')
    size = image_parser.add_mutually_exclusive_group()
    size.add_argument('--height', type=positive, default=256)
    size.add_argument('--max-size', type=positive, help='fit content inside N x N; never upscale')
    sheet_parser = sub.add_parser('sheet', help='equal cells in supplied frame order')
    sheet_parser.add_argument('inputs', nargs='+', type=Path)
    sheet_parser.add_argument('--output', type=Path, required=True)
    sheet_parser.add_argument('--json', type=Path, help='default: output with .json suffix')
    sheet_parser.add_argument('--names', nargs='+', help='explicit unique frame names in input order')
    sheet_parser.add_argument('--format', choices=['atlas', 'spritesheet'], default='atlas')
    sheet_parser.add_argument('--height', type=positive, default=256)
    sheet_parser.add_argument('--columns', type=positive, default=4)
    sheet_parser.add_argument('--trim', action='store_true', help='only for independent frames; may cause animation jitter')
    sheet_parser.add_argument('--align', choices=['center', 'bottom'], default='center')
    for command in (image_parser, sheet_parser):
        command.add_argument('--padding', type=int, default=0 if command is image_parser else 2)
        command.add_argument('--force', action='store_true')
    args = parser.parse_args()
    try:
        if args.padding < 0:
            raise ValueError('padding must be nonnegative')
        dst = destination(args.output)
        if dst.suffix.lower() != '.png':
            raise ValueError('image output must be .png')
        if args.command == 'image':
            check_outputs([dst], [args.input], args.force)
            im = load(args.input)
            im = trim(im, args.alpha_threshold) if not args.no_trim else im
            im = pad(resize(im, args.height, args.max_size), args.padding, args.square)
            im.save(dst)
            print(f'{dst}: {im.width}x{im.height} RGBA')
        else:
            meta = destination(args.json or dst.with_suffix('.json'))
            if meta.suffix.lower() != '.json':
                raise ValueError('metadata output must be .json')
            check_outputs([dst, meta], args.inputs, args.force)
            names = args.names or [p.stem for p in args.inputs]
            if len(names) != len(args.inputs):
                raise ValueError('--names count must match input count')
            sheet, frames, width, height = make_sheet([load(p) for p in args.inputs], names,
                args.height, args.columns, args.padding, args.trim, args.align)
            if args.format == 'atlas':
                data = {'frames': frames, 'meta': {'app': 'jura-world/tools/postprocess.py',
                        'version': '1', 'image': dst.name, 'format': 'RGBA8888',
                        'size': {'w': sheet.width, 'h': sheet.height}, 'scale': '1'}}
            else:
                data = {'image': dst.name, 'config': {'frameWidth': width, 'frameHeight': height,
                        'startFrame': 0, 'endFrame': len(args.inputs)-1, 'margin': 0, 'spacing': 0},
                        'frameNames': names}
            sheet.save(dst)
            meta.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
            print(f'{dst}: {sheet.width}x{sheet.height}; {len(frames)} frames; {meta}')
        return 0
    except (ValueError, OSError) as exc:
        print(f'Error: {exc}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
