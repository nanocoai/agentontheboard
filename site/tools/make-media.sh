#!/bin/sh
# SPDX-License-Identifier: Apache-2.0
# Makes the site's pictures (run from the repository's top folder):
#   sh site/tools/make-media.sh [<folder with the app's pictures>]
# Needs ffmpeg and cwebp, and Chrome for the share picture.
# The screenshots are the app's own pictures (its --shots option) of a made-up demo office, "Example Office": its
# people and agents are made up. Given a folder, the script first copies in its <name>-1600.jpg and .webp
# (office-evening, office-day, card, leaderboard, shop, padel) and phone-720.jpg and .webp, and cuts the My score
# panel out of score-1600.jpg. It then makes the smaller WebP copies from the JPEGs in site/src/media. The small characters are cut from the default pack's
# preview sheets (packs/default/cast/*/preview.png, CC BY 4.0).
set -eu
out=site/src/media
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

shots=${1:-}
if [ -n "$shots" ]; then
  for name in office-evening office-day card leaderboard shop padel; do
    cp "$shots/$name-1600.jpg" "$out/$name.jpg"
    cp "$shots/$name-1600.webp" "$out/$name.webp"
  done
  cp "$shots/phone-720.jpg" "$out/phone.jpg"
  cp "$shots/phone-720.webp" "$out/phone.webp"
  # the My score panel with a little of the office around it (whole labels on both sides), 810x860
  ffmpeg -v error -y -i "$shots/score-1600.jpg" -vf "crop=810:860:360:20" "$tmp/score-panel.png"
  cwebp -quiet -q 82 -m 6 "$tmp/score-panel.png" -o "$out/score-panel.webp"
  ffmpeg -v error -y -i "$tmp/score-panel.png" -q:v 3 "$out/score-panel.jpg"
fi

# the smaller WebP copy of each screenshot (name:width)
for spec in office-evening:960 office-day:960 card:960 leaderboard:960 shop:800 padel:800 phone:480; do
  name=${spec%%:*}
  w=${spec#*:}
  ffmpeg -v error -y -i "$out/$name.jpg" -vf "scale=$w:-2:flags=lanczos" "$tmp/$name-$w.png"
  cwebp -quiet -q 80 -m 6 "$tmp/$name-$w.png" -o "$out/$name-$w.webp"
done

# the six bots: the first frame (idle) of each preview sheet, 320 px square, made 192 px
for bot in mint blue gold violet coral sky; do
  ffmpeg -v error -y -i "packs/default/cast/bot-$bot/preview.png" \
    -vf "crop=320:320:20:85,scale=192:192:flags=lanczos" "$tmp/bot-$bot.png"
  cwebp -quiet -q 85 -m 6 "$tmp/bot-$bot.png" -o "$out/bot-$bot.webp"
done

# the five pets, the same way
for pet in robo-pup turtle hamster corgi dragon; do
  ffmpeg -v error -y -i "packs/default/cast/$pet/preview.png" \
    -vf "crop=330:330:15:72,scale=192:192:flags=lanczos" "$tmp/pet-$pet.png"
  cwebp -quiet -q 85 -m 6 "$tmp/pet-$pet.png" -o "$out/pet-$pet.webp"
done

# the app's icon is the site's logo and favicon
cp client/app/icon.svg site/src/icon.svg

# the share picture (1200x630) for link previews: site/tools/og.html, rendered with headless Chrome
chrome=${CHROME:-"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}
if command -v "$chrome" >/dev/null 2>&1 || [ -x "$chrome" ]; then
  "$chrome" --headless=new --hide-scrollbars --no-first-run --no-default-browser-check --user-data-dir="$tmp/chrome" \
    --force-device-scale-factor=1 --window-size=1200,630 --virtual-time-budget=3000 \
    --screenshot="$tmp/og.png" "file://$PWD/site/tools/og.html" >/dev/null 2>&1
  ffmpeg -v error -y -i "$tmp/og.png" -q:v 3 "$out/og.jpg"
else
  echo "no Chrome found (set CHROME=/path/to/chrome): kept the old $out/og.jpg"
fi
ls -la "$out"
