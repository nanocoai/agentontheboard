#!/bin/bash
# SPDX-License-Identifier: Apache-2.0
# page.sh <padel|soccer> : the club's page on this computer (padel 4380, soccer 4381), with the test club of club.sh behind it:
#   http://localhost:4380/world/?as=ada
here=$(cd "$(dirname "$0")/.." && pwd); club=${1:-padel}; [ "$club" = padel ] && a=4380 b=8494 || { a=4381; b=8495; }
export OVER="$here" INDEX="$club.html" PORT="${PORT:-$a}" OFFICE="${OFFICE:-http://127.0.0.1:$b}"
if command -v fnm >/dev/null; then exec fnm exec --using 24 -- node "$here/../tools/serve.mjs"; else exec node "$here/../tools/serve.mjs"; fi
