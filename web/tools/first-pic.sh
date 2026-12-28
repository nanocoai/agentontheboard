#!/bin/bash
# first-pic.sh : the picture one sees while the page loads, wide and tall (public/first.webp, first-tall.webp), and a tiny soft copy of it inside index.html.
#   It is taken from the very place where the way in begins (public/office/arrive.js, FIRST), so the page only has to go on from it.
#   After a change there, or to the tower as it looks from outside, take it again. Needs the test office and the page server (README).
cd "$(dirname "$0")/.." || exit 1; rm -f work/first-wide.png work/first-tall.png
LONG=60 bash tools/film.sh "world/?as=ada&bare" tools/first-pic.js 1920 1080 1; LONG=60 bash tools/film.sh "world/?as=ada&bare" tools/first-pic.js 390 844 2
[ -f work/first-wide.png ] && [ -f work/first-tall.png ] || { echo "no picture was made"; exit 1; }
node tools/first-pic.mjs && cwebp -quiet -q 84 -resize 1760 0 work/first-wide.png -o public/first.webp && cwebp -quiet -q 84 work/first-tall.png -o public/first-tall.webp && ls -la public/first*.webp | awk '{print $5, $9}'
