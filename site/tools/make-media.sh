#!/bin/sh
# SPDX-License-Identifier: Apache-2.0
# Makes the site's pictures (run from the repository's top folder):
#   sh site/tools/make-media.sh
# Needs ffmpeg and cwebp, and Chrome for the share picture and the icons.
# It makes the WebP copies of the JPEGs in site/src/media/places, market (1280x800, and 640 px wide) and worlds (1600x900,
# and 960 px wide), copies the three robots' faces from the game, and takes the share picture (tools/og.html) and the icons.
# To change a picture, put the new JPEG in its place first. The films and their stills come from web/tools/trailer.
set -eu
out=site/src/media
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# <JPEG> <width of the small copy>
webps() {
  name=${1%.jpg}
  ffmpeg -v error -y -i "$1" "$tmp/full.png"
  cwebp -quiet -q 80 -m 6 "$tmp/full.png" -o "$name.webp"
  cwebp -quiet -q 78 -m 6 -resize "$2" 0 "$tmp/full.png" -o "$name-$2.webp"
}
for picture in "$out"/places/*.jpg "$out"/market/*.jpg; do webps "$picture" 640; done
for picture in "$out"/worlds/*.jpg; do webps "$picture" 960; done

# the robots that look back: strips of five faces (web/tools/screens-faces.sh)
for colour in coral mint sky; do cp "web/public/screens/faces/bot-$colour.webp" "$out/faces/$colour.webp"; done

# the app's icon is the site's logo and favicon
cp client/app/icon.svg site/src/icon.svg

# the share picture (1200x630) for link previews: site/tools/og.html, rendered with headless Chrome
chrome=${CHROME:-"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}
if command -v "$chrome" >/dev/null 2>&1 || [ -x "$chrome" ]; then
  "$chrome" --headless=new --hide-scrollbars --no-first-run --no-default-browser-check --user-data-dir="$tmp/chrome" \
    --force-device-scale-factor=1 --window-size=1200,630 --virtual-time-budget=3000 \
    --allow-file-access-from-files --screenshot="$tmp/og.png" "file://$PWD/site/tools/og.html" >/dev/null 2>&1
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
