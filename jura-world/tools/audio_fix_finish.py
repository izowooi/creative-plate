#!/usr/bin/env python3
"""Deterministic offline audio QA, selection and export for the audio fix round."""
import argparse
import hashlib
import json
from pathlib import Path
import tempfile

import numpy as np
from scipy import signal
import soundfile as sf

from phase3_audio_finish import run

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'art-src/audio-fix'
PUBLIC = ROOT / 'public/assets/audio'
RATE = 48000
DURATIONS = {'sfx_clear': 2.5, 'sfx_evolve': 1.2, 'sfx_magnet': .5,
             'sfx_unlock': .9, 'sfx_combo': .3, 'sfx_coin': .18,
             'sfx_button': .1, 'sfx_bomb': .45}


def convert(path):
    # Preserve native channel gain. FFmpeg's mono->stereo conversion attenuates
    # each channel by 3 dB and must not be used to measure a mono game's peak.
    # libsndfile honors Vorbis granule counts exactly (FFmpeg may omit 128
    # decoded samples on very short mono clips). Prefer it for final game QA.
    try:
        x, rate = sf.read(path, dtype='float32', always_2d=True)
        if rate == RATE:
            return x
    except (RuntimeError, sf.LibsndfileError):
        pass
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / 'decode.wav'
        run(['ffmpeg', '-y', '-v', 'error', '-i', str(path), '-ar', str(RATE), str(wav)])
        x, _ = sf.read(wav, dtype='float32', always_2d=True)
    return x


def db(value):
    return float(20 * np.log10(max(float(value), 1e-12)))


def metrics(x):
    mono = x.mean(axis=1) if x.ndim == 2 else x
    f, t, z = signal.stft(mono, RATE, nperseg=1024, noverlap=768)
    power = np.abs(z) ** 2
    energy = power.sum(axis=0)
    active = energy > max(energy.max() * .01, 1e-12)
    p = power[:, active] + 1e-18
    band = (f >= 150) & (f <= 14000)
    flat = np.exp(np.mean(np.log(p[band]), axis=0)) / np.mean(p[band], axis=0)
    total = p.sum()
    concentrated = np.sort(p, axis=0)[-6:].sum() / total
    return {'duration': round(len(x) / RATE, 6),
            'peakDbfs': round(db(np.max(np.abs(x))), 3),
            'rmsDbfs': round(db(np.sqrt(np.mean(x * x))), 3),
            'flatness': round(float(np.median(flat)), 7),
            'top6BinEnergy': round(float(concentrated), 6),
            'above6kEnergy': round(float(p[f > 6000].sum() / total), 6),
            'centroidHz': round(float((f[:, None] * p).sum() / total), 1)}


def fade(x, attack=.004, release=.03):
    x = x.copy()
    na = min(round(attack * RATE), len(x) // 3)
    nr = min(round(release * RATE), len(x) // 2)
    shape = (len(x.shape) - 1) * (1,)
    if na:
        x[:na] *= np.linspace(0, 1, na).reshape((na,) + shape)
    if nr:
        x[-nr:] *= np.linspace(1, 0, nr).reshape((nr,) + shape)
    return x


def candidate_clip(x, key):
    x = x.mean(axis=1) if x.ndim > 1 else x.copy()
    n = round(DURATIONS[key] * RATE)
    frame = 480
    # Frame RMS avoids triggering on a single low-energy decoder spike.
    pad = np.pad(x, (0, (-len(x)) % frame))
    energy = np.sqrt(np.mean(pad.reshape(-1, frame) ** 2, axis=1))
    active = np.flatnonzero(energy > max(energy.max() * .06, .0001))
    start = max(0, int(active[0]) * frame - 192) if len(active) else 0
    # Include the whole significant event. Modest tempo adjustment preserves pitch
    # and avoids cutting off the final reward chord just to meet the game duration.
    end_active = np.flatnonzero(energy > max(energy.max() * .03, .00005))
    end = min(len(x), (int(end_active[-1]) + 1) * frame + 1440) if len(end_active) else len(x)
    event = x[start:end]
    tempo = max(1., len(event) / n)
    if len(event) > n:
        with tempfile.TemporaryDirectory() as tmp:
            inp, out = Path(tmp) / 'in.wav', Path(tmp) / 'out.wav'
            sf.write(inp, event, RATE, subtype='PCM_24')
            factor = len(event) / n
            filters = []
            while factor > 2:
                filters.append('atempo=2')
                factor /= 2
            filters.append(f'atempo={factor:.8f}')
            run(['ffmpeg', '-y', '-v', 'error', '-i', str(inp), '-af', ','.join(filters), str(out)])
            event, _ = sf.read(out, dtype='float32')
    y = np.pad(event[:n], (0, max(0, n - len(event))))
    return fade(y, .003, min(.12, DURATIONS[key] * .18)), start / RATE, end / RATE, tempo


def encode(key, x, target=None):
    kind = 'bgm' if key.startswith('bgm_') else 'sfx'
    master = OUT / 'masters' / f'{key}.wav'
    master.parent.mkdir(parents=True, exist_ok=True)
    public = PUBLIC / kind / f'{key}.ogg'
    # Keep untouched pre-round game bytes locally, once, as ignored WAVs.
    backup = OUT / 'before' / f'{key}.wav'
    if public.exists() and not backup.exists():
        backup.parent.mkdir(parents=True, exist_ok=True)
        sf.write(backup, convert(public), RATE, subtype='PCM_24')
    for iteration in range(6):
        sf.write(master, x, RATE, subtype='PCM_24')
        run(['ffmpeg', '-y', '-v', 'error', '-i', str(master), '-map_metadata', '-1',
             '-c:a', 'libvorbis', '-q:a', '5', str(public)])
        decoded = convert(public)
        peak = db(np.abs(decoded).max())
        if target is None or abs(target - peak) < .05:
            break
        x = x * 10 ** ((target - peak) / 20)
    m = metrics(decoded)
    m.update({'key': key, 'path': str(public.relative_to(ROOT)),
              'sampleRate': RATE, 'channels': 2 if kind == 'bgm' else 1,
              'bytes': public.stat().st_size,
              'sha256': hashlib.sha256(public.read_bytes()).hexdigest()})
    return m


def sfx():
    ledger = json.loads((OUT / 'ledger.json').read_text())
    comparisons, selections, final = [], {}, []
    for key in DURATIONS:
        candidates = []
        for row in ledger:
            if row['key'] != key or row['status'] != 'downloaded':
                continue
            x = convert(OUT / 'candidates' / (row['candidate'] + '.wav'))
            y, start, end, tempo = candidate_clip(x, key)
            m = metrics(y)
            # Tone concentration and low flatness reject hiss, scraping and rustle.
            score = (m['top6BinEnergy'] - 2 * m['flatness']
                     - .6 * m['above6kEnergy'])
            # Avoid excessive speed-up when a similarly clean, compact take exists.
            score -= .12 * max(0, tempo - 2)
            if key == 'sfx_magnet':
                ridge = []
                for chunk in np.array_split(y, 8):
                    f, power = signal.welch(chunk, RATE, nperseg=min(len(chunk),4096))
                    ridge.append(max(80., f[np.argmax(power)]))
                jitter = float(np.mean(np.abs(np.diff(12*np.log2(ridge), n=2))))
                m['ridgeJitterSemitones'] = round(jitter, 4)
                m['ridgeHz'] = [round(v) for v in ridge]
                score -= .035*jitter
                if np.argmax(ridge) in (0, 7):
                    score -= .2
            m.update({'candidate': row['candidate'], 'sourceDuration': len(x) / RATE,
                      'cropStart': start, 'cropEnd': end, 'tempoFactor': round(tempo,6),
                      'score': round(score, 6)})
            comparisons.append(m)
            candidates.append((score, y, row['candidate']))
        if not candidates:
            raise RuntimeError('Missing generated candidates for ' + key)
        _, x, chosen = max(candidates, key=lambda c: c[0])
        selections[key] = chosen
        # Low-pass gentle control only after raw candidate screening.
        cutoff = 6000 if key in ('sfx_magnet', 'sfx_button', 'sfx_bomb') else 10000
        x = signal.sosfilt(signal.butter(2, cutoff, fs=RATE, output='sos'), x)
        if key == 'sfx_combo':
            # Resample a single master to preserve the same timbre with distinct steps.
            for suffix, semitones in (('_low', -4), ('_mid', 0), ('', 3), ('_high', 7)):
                ratio = 2 ** (semitones / 12)
                y = signal.resample_poly(x, round(10000 / ratio), 10000)
                y = fade(np.pad(y[:len(x)], (0, max(0, len(x) - len(y)))), .003, .04)
                y *= 10 ** (-6 / 20) / max(np.abs(y).max(), 1e-9)
                m = encode(key + suffix, y, -6)
                m.update({'selectedCandidate': chosen, 'pitchSemitones': semitones})
                final.append(m)
        else:
            target = -9 if key == 'sfx_button' else -6 if key in ('sfx_clear', 'sfx_evolve', 'sfx_unlock') else -8
            x *= 10 ** (target / 20) / max(np.abs(x).max(), 1e-9)
            m = encode(key, x, target)
            m['selectedCandidate'] = chosen
            final.append(m)
        print('selected', key, chosen, flush=True)
    (OUT / 'candidate-metrics.json').write_text(json.dumps(comparisons, indent=2) + '\n')
    (OUT / 'sfx-validation.json').write_text(json.dumps(final, indent=2) + '\n')


def repairs():
    final = []
    for key in ('sfx_revive', 'sfx_telegraph', 'sfx_gameover'):
        before = OUT / 'before' / (key + '.wav')
        source = before if before.exists() else PUBLIC / 'sfx' / (key + '.ogg')
        x = convert(source).mean(axis=1)
        if key == 'sfx_revive':
            # Remove the noisy 300ms preroll completely, preserve chime and pad its tail.
            x = np.pad(x[round(.3*RATE):], (0, round(.3*RATE)))
            x = fade(x, .008, .04)
        elif key == 'sfx_telegraph':
            x = signal.sosfilt(signal.butter(2, 3600, fs=RATE, output='sos'), x)
            x = fade(x, .004, .035)
        else:
            x = fade(x, .004, .3)
        if key in ('sfx_revive', 'sfx_telegraph'):
            target = -8 if key == 'sfx_revive' else -10
            x *= 10 ** (target / 20) / max(np.abs(x).max(), 1e-9)
            final.append(encode(key, x, target))
        else:
            final.append(encode(key, x))
    (OUT / 'repair-validation.json').write_text(json.dumps(final, indent=2) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('mode', choices=['sfx', 'repairs'])
    args = parser.parse_args()
    sfx() if args.mode == 'sfx' else repairs()
