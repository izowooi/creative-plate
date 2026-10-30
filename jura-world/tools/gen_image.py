#!/usr/bin/env python3
"""OpenAI image generation/edit CLI. Only requests and Pillow are external dependencies."""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor, as_completed
from contextlib import ExitStack
from datetime import datetime, timezone
import fcntl
import hashlib
import io
import json
import mimetypes
import os
from pathlib import Path
import sys
import tempfile
import time

import requests
from PIL import Image
from style import STYLE

ROOT = Path(__file__).resolve().parents[1]
LOG = ROOT / 'tools/.gen-log.jsonl'
MODELS = {'sunburst': 'gpt-image-2.5-sunburst', 'flare': 'gpt-image-2.5-flare'}


def output_path(value):
    path = Path(value).expanduser().resolve()
    if path.is_relative_to(ROOT / 'references'):
        raise ValueError('references/ is read-only')
    if path.suffix.lower() != '.png':
        raise ValueError('output must have a .png extension')
    return path


def load_key():
    key = os.environ.get('OPEN_AI_KEY') or os.environ.get('OPENAI_API_KEY')
    if not key:
        path = ROOT / '.env.local'
        if path.exists():
            for line in path.read_text().splitlines():
                name, sep, value = line.strip().partition('=')
                if sep and name.strip() == 'OPEN_AI_KEY':
                    key = value.strip().strip('\"\'')
                    break
    if not key:
        raise ValueError('Set OPEN_AI_KEY or OPENAI_API_KEY, or OPEN_AI_KEY in .env.local')
    return key


def prepare(job):
    allowed = {'mode', 'model', 'size', 'quality', 'transparent', 'output',
               'prompt', 'prompt_file', 'references', 'style', 'force'}
    if set(job) - allowed:
        raise ValueError('unknown job fields: ' + ', '.join(sorted(set(job) - allowed)))
    item = dict(job)
    item['mode'] = item.get('mode', 'generate')
    if item['mode'] not in ('generate', 'edit'):
        raise ValueError('mode must be generate or edit')
    for field in ('transparent', 'style', 'force'):
        if field in item and not isinstance(item[field], bool):
            raise ValueError(field + ' must be a JSON boolean')
    if bool(item.get('prompt')) == bool(item.get('prompt_file')):
        raise ValueError('provide exactly one prompt or prompt_file per job')
    prompt = Path(item['prompt_file']).read_text() if item.get('prompt_file') else item['prompt']
    if not isinstance(prompt, str) or not prompt.strip():
        raise ValueError('prompt must be a nonempty string')
    item['prompt'] = prompt.strip() + ('\n\n' + STYLE if item.get('style', True) else '')
    item['model'] = MODELS.get(item.get('model', 'sunburst'), item.get('model', 'sunburst'))
    item['output'] = output_path(item['output'])
    item.setdefault('size', '1024x1024')
    item.setdefault('quality', 'high')
    if item['quality'] not in ('auto', 'low', 'medium', 'high'):
        raise ValueError('quality must be auto, low, medium or high')
    if item['size'] not in ('auto', '1024x1024', '1024x1536', '1536x1024'):
        raise ValueError('unsupported size')
    refs = item.get('references', [])
    if not isinstance(refs, list) or not all(isinstance(p, str) for p in refs):
        raise ValueError('references must be a list of file paths')
    item['references'] = [Path(p).expanduser().resolve() for p in refs]
    if (item['mode'] == 'edit') != bool(refs):
        raise ValueError('edit requires references; generate accepts text only')
    for path in item['references']:
        with Image.open(path) as im:
            im.verify()
    if item['output'] in item['references']:
        raise ValueError('output cannot overwrite a reference')
    return item


def append_log(record):
    LOG.parent.mkdir(parents=True, exist_ok=True)
    with LOG.open('a') as stream:
        fcntl.flock(stream, fcntl.LOCK_EX)
        stream.write(json.dumps(record, ensure_ascii=False) + '\n')
        stream.flush()
        fcntl.flock(stream, fcntl.LOCK_UN)


def run_job(job, key):
    dst = job['output']
    if dst.exists() and not job.get('force', False):
        return True, f'skip {dst}'
    started = time.monotonic()
    record = {'timestamp': datetime.now(timezone.utc).isoformat(), 'mode': job['mode'],
              'model': job['model'], 'prompt_sha256': hashlib.sha256(job['prompt'].encode()).hexdigest(),
              'output': str(dst), 'size': job['size'], 'quality': job['quality']}
    status = 'failed'
    tmp = None
    try:
        payload = {k: job[k] for k in ('model', 'prompt', 'size', 'quality')}
        payload.update(n=1, output_format='png',
                       background='transparent' if job.get('transparent', False) else 'auto')
        headers = {'Authorization': 'Bearer ' + key}
        with ExitStack() as stack:
            if job['mode'] == 'edit':
                fields = [(k, (None, str(v))) for k, v in payload.items()]
                for path in job['references']:
                    fields.append(('image[]', (path.name, stack.enter_context(path.open('rb')),
                                  mimetypes.guess_type(path.name)[0] or 'application/octet-stream')))
                response = requests.post('https://api.openai.com/v1/images/edits',
                                         headers=headers, files=fields, timeout=(30, 600))
            else:
                response = requests.post('https://api.openai.com/v1/images/generations',
                                         headers=headers, json=payload, timeout=(30, 600))
        if not response.ok:
            # API messages may echo sensitive inputs; never print or persist response bodies.
            raise RuntimeError(f'API HTTP {response.status_code}; no automatic retry (cost control)')
        data = response.json()
        raw = base64.b64decode(data['data'][0]['b64_json'], validate=True)
        with Image.open(io.BytesIO(raw)) as im:
            im.load()
            if im.format != 'PNG':
                raise ValueError('API returned a non-PNG image')
            if job.get('transparent') and im.convert('RGBA').getchannel('A').getextrema()[0] == 255:
                raise ValueError('API returned no transparent pixels')
            record['dimensions'] = list(im.size)
        dst.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=dst.parent, suffix='.tmp', delete=False) as stream:
            tmp = Path(stream.name)
            stream.write(raw)
        os.replace(tmp, dst)
        tmp = None
        status = 'ok'
        return True, f'ok {dst} ({time.monotonic() - started:.1f}s)'
    except RuntimeError as exc:
        return False, f'failed {dst}: {exc}'
    except Exception as exc:
        # Do not stringify requests exceptions: they can carry request content.
        return False, f'failed {dst}: {type(exc).__name__} (response/input details suppressed)'
    finally:
        if tmp is not None:
            tmp.unlink(missing_ok=True)
        record.update(status=status, elapsed_seconds=round(time.monotonic() - started, 3))
        append_log(record)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['generate', 'edit'], nargs='?')
    parser.add_argument('--jobs', type=Path, help='JSON array, or {defaults: {...}, jobs: [...]}')
    parser.add_argument('--workers', type=int, choices=range(1, 7), default=4)
    parser.add_argument('--model', default='sunburst')
    parser.add_argument('--size', default='1024x1024')
    parser.add_argument('--quality', default='high')
    parser.add_argument('--transparent', action='store_true')
    parser.add_argument('--output')
    prompt = parser.add_mutually_exclusive_group()
    prompt.add_argument('--prompt')
    prompt.add_argument('--prompt-file')
    parser.add_argument('--references', nargs='+', default=[])
    parser.add_argument('--no-style', action='store_true')
    parser.add_argument('--force', action='store_true')
    parser.add_argument('--dry-run', action='store_true', help='validate without API calls or keys')
    args = parser.parse_args()
    try:
        if args.jobs:
            if args.mode or args.output or args.prompt or args.prompt_file or args.references:
                raise ValueError('--jobs cannot be mixed with single-job inputs')
            data = json.loads(args.jobs.read_text())
            defaults = data.get('defaults', {}) if isinstance(data, dict) else {}
            entries = data['jobs'] if isinstance(data, dict) else data
            if not isinstance(entries, list) or not entries:
                raise ValueError('jobs must be a nonempty array')
            jobs = [prepare({**defaults, **entry}) for entry in entries]
            # Job/default properties own generation settings; --force overrides for reruns.
            if args.force:
                for job in jobs:
                    job['force'] = True
        else:
            if not args.mode or not args.output:
                raise ValueError('single job requires mode and --output')
            jobs = [prepare({'mode': args.mode, 'model': args.model, 'size': args.size,
                             'quality': args.quality, 'transparent': args.transparent,
                             'output': args.output, 'prompt': args.prompt, 'prompt_file': args.prompt_file,
                             'references': args.references, 'style': not args.no_style, 'force': args.force})]
        outputs = [job['output'] for job in jobs]
        if len(set(outputs)) != len(outputs):
            raise ValueError('duplicate output paths in jobs')
        if args.dry_run:
            for job in jobs:
                print(f"valid {job['mode']} {job['model']} -> {job['output']}")
            return 0
        pending = [job for job in jobs if not job['output'].exists() or job.get('force')]
        for job in jobs:
            if job not in pending:
                print(f"skip {job['output']}")
        if not pending:
            return 0
        key = load_key()
        failed = False
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            futures = [pool.submit(run_job, job, key) for job in pending]
            for future in as_completed(futures):
                ok, message = future.result()
                print(message, flush=True)
                failed |= not ok
        return int(failed)
    except (ValueError, KeyError, TypeError, OSError) as exc:
        print(f'Invalid configuration ({type(exc).__name__}); check paths, job schema and credentials.', file=sys.stderr)
        return 2


if __name__ == '__main__':
    sys.exit(main())
