#!/bin/zsh
# 생성한 원본(이미지 webp, 음악·음성 *_raw.mp3)을 줄이고 다듬어 public/ 아래에 넣는다.
# 사용: scripts/pack-assets.sh <이미지 원본 폴더> <음원 원본 폴더>
#   이미지 원본: node scripts/gen-images.mjs scripts/image-jobs.json <폴더>
#   음원 원본:   node scripts/gen-music.mjs <폴더>, node scripts/gen-voice.mjs <폴더>/voice
set -e
RAW=$1
AUDIO=$2
OUT=$(cd "$(dirname "$0")/.." && pwd)/public

conv() { ffmpeg -y -loglevel error -i "$1" -vf "scale=$3:-2" -c:v libwebp -quality $4 "$2"; }

if [[ -n "$RAW" ]]; then
  mkdir -p $OUT/images/{char,foe,art,bg}
  for f in $RAW/*.webp; do
    id=${${f:t}%.webp}
    case $id in
      foe-cheonma) conv $f $OUT/images/foe/cheonma.webp 832 84 ;;
      foe-*) conv $f $OUT/images/foe/${id#foe-}.webp 720 80 ;;
      hero) conv $f $OUT/images/foe/hero.webp 720 80 ;;
      art-*) conv $f $OUT/images/art/${id#art-}.webp 400 80 ;;
      bg-lobby) conv $f $OUT/images/bg/lobby.webp 1536 84 ;;
      bg-*) conv $f $OUT/images/bg/${id#bg-}.webp 1536 78 ;;
      cut-*) conv $f $OUT/images/bg/$id.webp 1280 78 ;;
      *) conv $f $OUT/images/char/$id.webp 600 80 ;;
    esac
  done
fi

if [[ -n "$AUDIO" ]]; then
  mkdir -p $OUT/audio/voice
  for n in inn raid boss victory; do
    ffmpeg -y -loglevel error -i $AUDIO/${n}_raw.mp3 -af "loudnorm=I=-16:TP=-1.5,afade=t=in:d=0.4" -ac 2 -b:a 128k $OUT/audio/$n.mp3
  done
  # 내레이션은 살짝 울리게
  for n in start inner empty success fail; do
    ffmpeg -y -loglevel error -i $AUDIO/voice/${n}_raw.mp3 -af "aecho=0.8:0.6:60:0.25,loudnorm=I=-14:TP=-1.5" -b:a 96k $OUT/audio/voice/$n.mp3
  done
  # 천마는 음정을 낮추고 큰 전각처럼 길게 울린다
  for n in cheonma cheonmaWin cheonmaLose; do
    ffmpeg -y -loglevel error -i $AUDIO/voice/${n}_raw.mp3 -af "asetrate=24000*0.84,aresample=24000,atempo=1.08,aecho=0.8:0.75:110|220:0.4|0.25,loudnorm=I=-13:TP=-1.5" -b:a 96k $OUT/audio/voice/$n.mp3
  done
  for n in sword plum; do
    ffmpeg -y -loglevel error -i $AUDIO/voice/${n}_raw.mp3 -af "aecho=0.8:0.7:90:0.35,loudnorm=I=-13:TP=-1.5" -b:a 96k $OUT/audio/voice/$n.mp3
  done
fi
