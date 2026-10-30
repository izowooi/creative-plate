#!/usr/bin/env python3
"""Measure actual beats, match phrase boundaries, and render circular FFmpeg loops."""
import json
import re
from pathlib import Path
import tempfile

import numpy as np
from scipy import signal
import soundfile as sf

from audio_fix_finish import OUT, PUBLIC, RATE, ROOT, db, encode
from phase3_audio_finish import convert, run


def loudness(path):
    p = run(['ffmpeg', '-hide_banner', '-i', str(path), '-af',
             'ebur128=peak=true', '-f', 'null', '-'])
    summary = p.stderr[p.stderr.rfind('Summary:'):]
    integrated = float(re.search(r'I:\s*(-?[\d.]+) LUFS',summary).group(1))
    peak = float(re.search(r'Peak:\s*(-?[\d.]+) dBFS',summary).group(1))
    return integrated, peak


def find_grid(x, prior, end):
    mono = x.mean(axis=1)[::4]
    f, t, z = signal.stft(mono, 12000, nperseg=1024, noverlap=904)
    a = np.log1p(np.abs(z) * 30)
    novelty = np.maximum(np.diff(a, axis=1), 0).sum(axis=0)
    novelty = np.maximum(novelty - np.mean(novelty), 0)
    best = (-1, 0, 0)
    for bpm in np.arange(prior-2, prior+2, .025):
        beat = 60 / bpm
        for offset in np.arange(0, beat, .01):
            times = np.arange(offset, end, beat)
            times = times[times > 6]
            score = np.interp(times, t[1:], novelty).mean()
            if score > best[0]:
                best = (score, bpm, offset)
    return float(best[1]), float(best[2])


def signature(x, start, duration):
    y = x[round(start*RATE):round((start+duration)*RATE)].mean(axis=1)
    f, p = signal.welch(y, RATE, nperseg=4096)
    bands = np.geomspace(80, 12000, 25)
    spec = np.array([p[(f >= a) & (f < b)].sum() for a, b in zip(bands[:-1], bands[1:])])
    spec /= max(np.linalg.norm(spec), 1e-12)
    chroma = np.zeros(12)
    valid = (f > 180) & (f < 5000)
    notes = np.round(69 + 12*np.log2(f[valid]/440)).astype(int) % 12
    np.add.at(chroma, notes, p[valid])
    chroma /= max(np.linalg.norm(chroma), 1e-12)
    return spec, chroma, db(np.sqrt(np.mean(y*y)))


def main():
    reports = []
    for key, prior, safe_end in [('bgm_title',80,78), ('bgm_meadow',120,78), ('bgm_boss',120,66)]:
        source = ROOT/'art-src/phase3/audio'/(key+('.source-v2' if key=='bgm_title' else '.source'))
        x = convert(source)
        bpm, offset = find_grid(x, prior, safe_end)
        beat = 60/bpm
        cross = beat if beat >= .5 else beat*2
        choices = []
        for beats in (64, 96, 128):
            span = beats*beat
            for index in range(8, round(safe_end/beat)):
                start = offset + index*beat
                end = start+span
                if end+cross > safe_end or span < 30:
                    continue
                s1, c1, r1 = signature(x,start,cross)
                s2, c2, r2 = signature(x,end,cross)
                # Penalize quiet intros, differing instrumentation and harmony.
                score = (np.dot(s1,s2)+np.dot(c1,c2)-abs(r1-r2)*.08
                         -.025*max(0,-23-min(r1,r2)) + span*.002)
                choices.append({'start':start, 'end':end, 'beats':beats, 'score':float(score),
                                'rmsStart':r1, 'rmsEnd':r2,
                                'spectrumCosine':float(np.dot(s1,s2)),
                                'chromaCosine':float(np.dot(c1,c2))})
        choices.sort(key=lambda r:r['score'], reverse=True)
        chosen = choices[0]
        start,end = chosen['start'],chosen['end']
        with tempfile.TemporaryDirectory() as tmp:
            inp,out = Path(tmp)/'source.wav',Path(tmp)/'loop.wav'
            sf.write(inp,x,RATE,subtype='PCM_24')
            # Tail and head cover the same beat. The file boundary itself remains
            # contiguous source audio; its circular crossfade is at the beginning.
            filt = (f'[0:a]asplit=3[h][b][t];'
                    f'[h]atrim=start={start}:end={start+cross},asetpts=PTS-STARTPTS[head];'
                    f'[b]atrim=start={start+cross}:end={end},asetpts=PTS-STARTPTS[body];'
                    f'[t]atrim=start={end}:end={end+cross},asetpts=PTS-STARTPTS[tail];'
                    f'[tail][head]acrossfade=d={cross}:c1=qsin:c2=qsin[bridge];'
                    '[bridge][body]concat=n=2:v=0:a=1[out]')
            run(['ffmpeg','-y','-v','error','-i',str(inp),'-filter_complex',filt,
                 '-map','[out]','-ar',str(RATE),'-c:a','pcm_s24le',str(out)])
            y=convert(out)
            integrated,_ = loudness(out)
            y *= 10**((-17.9-integrated)/20)
            m = encode(key,y)
            public=PUBLIC/'bgm'/(key+'.ogg')
            integrated,tp = loudness(public)
            for _ in range(4):
                if abs(integrated+17.9)<.05:
                    break
                # Damped gain correction avoids the Vorbis/gating threshold
                # oscillation around a meter rounded to tenths of a LU.
                y *= 10**((.6*(-17.9-integrated))/20)
                m=encode(key,y)
                integrated,tp=loudness(public)
            decoded=convert(public)
            # Twelve-second wraparound excerpts for the final listener.
            qa=OUT/'seams';qa.mkdir(exist_ok=True)
            sf.write(qa/(key+'-seam.wav'),np.concatenate([decoded[-6*RATE:],decoded[:6*RATE]]),RATE,subtype='PCM_24')
            m.update({'integratedLUFS':integrated,'truePeakDbtp':tp,'measuredBpm':round(bpm,3),
                      'crossfadeSeconds':round(cross,6),'loop':chosen,
                      'seamStepDbfs':round(db(np.abs(decoded[-1]-decoded[0]).max()),3),
                      'seamRmsDifferenceDb':round(db(np.sqrt(np.mean(decoded[-2400:]**2)))-db(np.sqrt(np.mean(decoded[:2400]**2))),3),
                      'candidateCount':len(choices),'topCandidates':choices[:5]})
            reports.append(m)
            print(key,'BPM',round(bpm,3),'loop',round(start,3),round(end,3),
                  'LUFS',integrated,'seam dBFS',m['seamStepDbfs'],flush=True)
    (OUT/'loop-validation.json').write_text(json.dumps(reports,indent=2)+'\n')


if __name__=='__main__':
    main()
