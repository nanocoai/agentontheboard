#!/bin/bash
# SPDX-License-Identifier: Apache-2.0
# screens-faces.sh : the portraits of the robots for the screens (public/screens/faces/*.webp), taken from the real robots.
# The page hands them over as they are, and libwebp's cwebp packs them: a quarter smaller than what a browser writes, and one sees no difference.
# (They stay 320 points for each mood. A phone with three points a step shows them up to 672 points wide.)
set -eu; cd "$(dirname "$0")/.."; mkdir -p work/faces public/screens/faces; rm -f work/faces/*
bash tools/film.sh "world/" tools/screens-faces.js 1280 1280 1
for f in work/faces/bot-*.png; do cwebp -quiet -q 82 -alpha_q 70 -m 6 -sharp_yuv "$f" -o "public/screens/faces/$(basename "$f" .png).webp"; done; ls -la public/screens/faces
