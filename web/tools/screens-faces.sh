#!/bin/bash
# SPDX-License-Identifier: Apache-2.0
# screens-faces.sh : the portraits of the robots for the screens (public/screens/faces/*.webp), taken from the real robots.
set -eu; cd "$(dirname "$0")/.."; mkdir -p work/faces public/screens/faces; rm -f work/faces/*.webp
bash tools/film.sh "world/" tools/screens-faces.js 1280 1280 1; cp work/faces/*.webp public/screens/faces/; ls -la public/screens/faces
