#!/bin/sh
# SPDX-License-Identifier: Apache-2.0
# Everything one sees on the page and in the README, taken from the demo itself: site/tools/pictures.mjs does it, and says what it needs.
#   PW=<folder of playwright-core> sh site/tools/make-media.sh            all pictures and films
#   PW=… sh site/tools/make-media.sh icons                                favicon.ico and the home-screen icon, from client/app/icon.svg
exec node "$(dirname "$0")/pictures.mjs" "$@"
