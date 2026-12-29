#!/bin/sh
# SPDX-License-Identifier: Apache-2.0
# Makes the site's pictures (run from the repository's top folder):
#   sh site/tools/make-media.sh
# Needs ffmpeg and cwebp, and Chrome for the share picture and the icons.
# It makes the WebP copies of the JPEGs in site/src/media/places and shop (1280x800, and 640 px wide), copies the three
# robots' faces from the game, and takes the share pictures (tools/og.html) and the icons.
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
for picture in "$out"/places/*.jpg "$out"/shop/*.jpg; do webps "$picture" 640; done

# the robots that look back: strips of five faces (web/tools/screens-faces.sh)
for colour in coral mint sky; do cp "web/public/screens/faces/bot-$colour.webp" "$out/faces/$colour.webp"; done

# the app's icon is the site's logo and favicon
cp client/app/icon.svg site/src/icon.svg

# the share pictures (1200x630) for link previews: site/tools/og.html, rendered with headless Chrome. The page's own, and one for
# each world that one can walk into
chrome=${CHROME:-"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}
# <name of the picture> <size> <page> [more for Chrome]: $tmp/<name>.png. A busy computer makes Chrome end with an error after the
# picture is written, so the picture is what counts.
photo() {
  name=$1 size=$2 page=$3; shift 3
  "$chrome" --headless=new --hide-scrollbars --no-first-run --no-default-browser-check --use-mock-keychain --password-store=basic --user-data-dir="$tmp/chrome" \
    --force-device-scale-factor=1 --window-size="$size" --virtual-time-budget=3000 "$@" --screenshot="$tmp/$name.png" "file://$PWD/$page" >/dev/null 2>&1 || true
  [ -s "$tmp/$name.png" ] || { echo "Chrome made no picture of $page"; exit 1; }
}
if command -v "$chrome" >/dev/null 2>&1 || [ -x "$chrome" ]; then
  for of in "" house tower padel soccer; do
    case $of in "") to=og ;; house|tower) to=og-$of ;; *) to=worlds/og-$of ;; esac
    photo "og-$of" 1200,630 "site/tools/og.html?of=$of" --allow-file-access-from-files
    ffmpeg -v error -y -i "$tmp/og-$of.png" -q:v 3 "$out/$to.jpg"
  done
  # the home-screen icon (180x180): the logo on a full square
  photo touch 180,180 site/tools/touch-icon.html
  cp "$tmp/touch.png" site/src/apple-touch-icon.png
  # favicon.ico (32x32, for browsers that do not take the SVG): the logo with its round corners left transparent
  photo icon128 128,128 site/src/icon.svg --default-background-color=00000000
  ffmpeg -v error -y -i "$tmp/icon128.png" -vf scale=32:32:flags=lanczos -c:v png -f ico site/src/favicon.ico
else
  echo "no Chrome found (set CHROME=/path/to/chrome): kept the old share pictures, site/src/apple-touch-icon.png and site/src/favicon.ico"
fi
ls -la "$out"
