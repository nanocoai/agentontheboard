#!/bin/bash
# first-pic.sh [house|tower] [day|evening] : the picture one sees while the page loads, wide and tall, and a tiny soft copy of it inside index.html; and the
#   small picture of that look in the settings (public/screens/look-*.webp). The house has one for the day and one for the evening
#   (public/first-house-*.webp), the tower is first.webp and first-tall.webp. Without a word: both looks, both hours.
#   They are taken from the very place where the way in begins (public/house/game.js, begin; public/office/arrive.js, FIRST), so the page only has
#   to go on from it. After a change there, or to the house or the tower as it looks from outside, take them again. The house is the one of
#   "Walk in" (demo/): five teams, fifteen on each floor. Needs the page server, and for the tower the test office (README).
cd "$(dirname "$0")/.." || exit 1; mkdir -p work; touch work/first.begun
take() { LONG=60 bash tools/film.sh "$1" "$2" 1920 1080 1; LONG=60 bash tools/film.sh "$1" "$2" "${3:-390}" 844 2; } # (the house has more of its lawn beside it: a short phone shows it smaller)
made() { for f in "$@"; do [ "work/$f.png" -nt work/first.begun ] || { echo "no picture was made: $f"; exit 1; }; done; }
pack() { cwebp -quiet -m 6 -pass 6 -size "$3" $4 "work/$1.png" -o "public/$2.webp"; } # as sharp as it can be in so many bytes
small() { ffmpeg -v error -y -i "work/$1.png" -vf "crop=$2,scale=480:300:flags=lanczos" -frames:v 1 "work/look-$3.png" && cwebp -quiet -m 6 -q 80 "work/look-$3.png" -o "public/screens/look-$3.webp"; }
if [ "${1:-tower}" = tower ]; then
  take "world/?as=ada&look=tower&bare" tools/first-pic.js; made first-wide first-tall
  node tools/first-pic.mjs tower && pack first-wide first 154000 "-resize 1760 0" && pack first-tall first-tall 145000 && small first-wide 1280:800:600:60 tower || exit 1
fi
if [ "${1:-house}" = house ]; then
  hours="${2:-day evening}"; for hour in $hours; do take "house/?hour=$hour" tools/first-house.js 690; made "first-house-$hour-wide" "first-house-$hour-tall"; done
  node tools/first-pic.mjs house && for hour in $hours; do pack "first-house-$hour-wide" "first-house-$hour" 154000 "-resize 1760 0" && pack "first-house-$hour-tall" "first-house-$hour-tall" 145000 || exit 1; done && small first-house-day-wide iw*.625:iw*.390625:iw*.2966:ih*.02 house || exit 1
fi
ls -la public/first*.webp public/screens/look-*.webp | awk '{print $5, $9}'
