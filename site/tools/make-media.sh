#!/bin/sh
# SPDX-License-Identifier: Apache-2.0
# Makes the site's pictures (run from the repository's top folder):
#   sh site/tools/make-media.sh [<folder with the app's pictures>]
#   sh site/tools/make-media.sh --worlds <folder with soccer.jpg, padel.jpg and office.jpg>
# Needs ffmpeg and cwebp, and Chrome for the share picture.
# The screenshots are the app's own pictures (its --shots option) of a made-up demo office, "Example Office": its
# people and agents are made up. Given a folder, the script first copies in its <name>-1600.jpg and .webp
# (office-evening, office-day, card, leaderboard, shop, padel) and phone-720.jpg and .webp, and cuts the My score
# panel out of score-1600.jpg. It then makes the smaller WebP copies from the JPEGs in site/src/media. The small characters are cut from the default pack's
# preview sheets (packs/default/cast/*/preview.png, CC BY 4.0).
# --worlds makes only the "Start a world" section's pictures, from the three worlds' pictures (by day, rendered from
# the game as one set, 16:9, at least 1600 px wide): a 1600x900 JPEG of each in site/src/media/worlds/ and its WebP
# copies. The other pictures stay as they are.
set -eu
out=site/src/media
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$out/worlds" "$tmp/worlds"

# the world pictures' WebP copies, full size and 960 px wide, from their JPEGs
world_webps() {
  for name in soccer padel office; do
    ffmpeg -v error -y -i "$out/worlds/$name.jpg" "$tmp/worlds/$name.png"
    cwebp -quiet -q 80 -m 6 "$tmp/worlds/$name.png" -o "$out/worlds/$name.webp"
    ffmpeg -v error -y -i "$tmp/worlds/$name.png" -vf "scale=960:-2:flags=lanczos" "$tmp/worlds/$name-960.png"
    cwebp -quiet -q 80 -m 6 "$tmp/worlds/$name-960.png" -o "$out/worlds/$name-960.webp"
  done
}

if [ "${1:-}" = "--worlds" ]; then
  worlds=${2:?"--worlds needs a folder with soccer.jpg, padel.jpg and office.jpg"}
  for name in soccer padel office; do
    ffmpeg -v error -y -i "$worlds/$name.jpg" -vf "scale=1600:900:flags=lanczos" -q:v 3 "$out/worlds/$name.jpg"
  done
  world_webps
  ls -la "$out/worlds"
  exit 0
fi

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
for spec in office-evening:960 office-day:960 card:960 leaderboard:960 shop:800 padel:800 phone:480 board-app:960 browser:960; do
  name=${spec%%:*}
  w=${spec#*:}
  ffmpeg -v error -y -i "$out/$name.jpg" -vf "scale=$w:-2:flags=lanczos" "$tmp/$name-$w.png"
  cwebp -quiet -q 80 -m 6 "$tmp/$name-$w.png" -o "$out/$name-$w.webp"
done

# the board's and the browser's pictures, full size (their JPEGs are copied in by hand: see site/README.md)
for name in board-app board-phone browser; do
  ffmpeg -v error -y -i "$out/$name.jpg" "$tmp/$name.png"
  cwebp -quiet -q 80 -m 6 "$tmp/$name.png" -o "$out/$name.webp"
done

world_webps

# each video's still (its first frame, <name>-poster.jpg) as WebP, and a 960 px copy of the wide ones: the page
# shows the still under the video until it plays (build.mjs)
for poster in "$out"/*-poster.jpg; do
  name=$(basename "$poster" .jpg)
  ffmpeg -v error -y -i "$poster" "$tmp/$name.png"
  cwebp -quiet -q 78 -m 6 "$tmp/$name.png" -o "$out/$name.webp"
  if [ "$(ffprobe -v error -select_streams v:0 -show_entries stream=width -of csv=p=0 "$poster")" -gt 960 ]; then
    ffmpeg -v error -y -i "$tmp/$name.png" -vf "scale=960:-2:flags=lanczos" "$tmp/$name-960.png"
    cwebp -quiet -q 78 -m 6 "$tmp/$name-960.png" -o "$out/$name-960.webp"
  fi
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
  # the home-screen icon (180x180): the logo on a full square
  "$chrome" --headless=new --hide-scrollbars --no-first-run --no-default-browser-check --user-data-dir="$tmp/chrome" \
    --force-device-scale-factor=1 --window-size=180,180 --virtual-time-budget=2000 \
    --screenshot="site/src/apple-touch-icon.png" "file://$PWD/site/tools/touch-icon.html" >/dev/null 2>&1
  # favicon.ico (32x32, for browsers that do not take the SVG): the logo with its round corners left transparent
  "$chrome" --headless=new --hide-scrollbars --no-first-run --no-default-browser-check --user-data-dir="$tmp/chrome" \
    --force-device-scale-factor=1 --window-size=128,128 --default-background-color=00000000 --virtual-time-budget=2000 \
    --screenshot="$tmp/icon128.png" "file://$PWD/site/src/icon.svg" >/dev/null 2>&1
  ffmpeg -v error -y -i "$tmp/icon128.png" -vf scale=32:32:flags=lanczos -c:v png -f ico site/src/favicon.ico
else
  echo "no Chrome found (set CHROME=/path/to/chrome): kept the old $out/og.jpg, site/src/apple-touch-icon.png and site/src/favicon.ico"
fi
ls -la "$out"
