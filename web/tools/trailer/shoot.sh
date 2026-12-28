#!/bin/bash
# shoot.sh <shot> <w> <h> [more for the address, such as "&plan=huge"]: records one shot of the real page, picture by picture, into
# work/rec/<shot>[-tall]/0000.jpg ... It needs a page server with a test office (README.md here), at the port in SERVE (4320).
cd "$(dirname "$0")/../.." || exit 1; T=tools/trailer; mkdir -p work/rec; F=work/rec/run-$1-$2.js
cat $T/lib.js $T/$1.js > "$F"; { echo '(async()=>{'; cat "$F"; echo '})()'; } > "$F.check.mjs"; node --check "$F.check.mjs" || exit 1
LONG=${LONG:-120} nice -n 5 bash tools/film.sh "world/?as=${AS:-ada}&bare${4:-}" "$F" "$2" "$3" 1; cat "work/trailer-$1.txt" | head -14
