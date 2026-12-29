#!/bin/bash
# shoot.sh <shot> <w> <h> [more for the address, such as "&plan=huge"]: records one shot of the real page, picture by picture, into
# work/rec/<shot>[-tall]/0000.jpg ... It needs a page server (README.md here), at the port in SERVE (4320).
cd "$(dirname "$0")/../.." || exit 1; T=tools/trailer; mkdir -p work/rec; F=work/rec/run-$1-$2.js
# The house has "Walk in" with its made-up office, and a library of its own; the Tower opens in the test office. AT=6.2: only the picture of this second, as a draft. MORE: a line of script before the shot
LIB=lib P="world/?as=${AS:-ada}&bare&look=tower"; case $1 in house-strip) curl -s "http://localhost:${SERVE:-4320}/house/" | sed 's#/world/demo/start\.js#/trailer/house-many.js#' > work/house-many.html; LIB=lib-house P="house-many.html?hour=day&peek&bare";; house-*) LIB=lib-house P="house/?hour=day&peek&bare";; esac
{ echo "const AT = ${AT:-null}; ${MORE:-}"; cat $T/$LIB.js "$T/$1.js"; } > "$F"; { echo '(async()=>{'; cat "$F"; echo '})()'; } > "$F.check.mjs"; node --check "$F.check.mjs" || exit 1
LONG=${LONG:-120} nice -n 5 bash tools/film.sh "$P${4:-}" "$F" "$2" "$3" 1; cat "work/trailer-$1.txt" | head -14
