#!/bin/bash
# places.sh: the eight postcards (work/rec/places, made by the shot house-places) as files for the web page, site/src/media/places:
# <place>.jpg and <place>.webp, 1280 wide, and <place>-640.webp
set -eu; cd "$(dirname "$0")/../.."; IN=work/rec/places OUT=../site/src/media/places; mkdir -p "$OUT"
for n in orbit moon mars saturn comet nebula hole galaxy; do
  for w in 1280 640; do ffmpeg -v error -y -i "$IN/$n.jpg" -vf "scale=$w:-1:flags=lanczos+accurate_rnd+full_chroma_int" -update 1 "$IN/$n-$w.png"; done
  cwebp -quiet -m 6 -sharp_yuv -q "${Q:-80}" "$IN/$n-1280.png" -o "$OUT/$n.webp"; cwebp -quiet -m 6 -sharp_yuv -q "${Q:-80}" "$IN/$n-640.png" -o "$OUT/$n-640.webp"; ffmpeg -v error -y -i "$IN/$n-1280.png" -q:v 5 -update 1 "$OUT/$n.jpg"
done; ls -la "$OUT" | awk 'NF > 8 && $5 > 999 { printf "%s %d KB\n", $9, $5 / 1024 }'
