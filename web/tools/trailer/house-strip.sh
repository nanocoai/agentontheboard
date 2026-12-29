#!/bin/bash
# house-strip.sh [most bytes for the five tiles of one hour]: the tiles of the very tall picture (work/rec/house-strip, made by house-strip.js
# and house-cabin.js) as files for the web page: site/src/media/house/{day,evening}-1..5.webp, each also 640 wide, and cabin-{day,evening}.webp
# (clear around the cabin). As good as they can be with so many bytes.
cd "$(dirname "$0")/../.." || exit 1; MOST=${1:-850000}; IN=work/rec/house-strip; OUT=../site/src/media/house; mkdir -p "$OUT"
for h in day evening; do
  for Q in 70 66 62 59 56 53 50 47 44; do n=0; for i in 1 2 3 4 5; do cwebp -quiet -m 6 -sharp_yuv -q "$Q" "$IN/$h-$i.png" -o "$OUT/$h-$i.webp"; n=$((n + $(stat -f %z "$OUT/$h-$i.webp"))); done; [ "$n" -le "$MOST" ] && break; done
  m=0; for i in 1 2 3 4 5; do cwebp -quiet -m 6 -sharp_yuv -q $((Q + 4)) -resize 640 0 "$IN/$h-$i.png" -o "$OUT/$h-$i-640.webp"; m=$((m + $(stat -f %z "$OUT/$h-$i-640.webp"))); done
  cwebp -quiet -lossless -m 6 "$IN/cabin-$h-2x.png" -o "$OUT/cabin-$h.webp"; echo "$h: quality $Q, $((n / 1000)) kB, 640 wide $((m / 1000)) kB"
done
