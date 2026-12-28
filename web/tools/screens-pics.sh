#!/bin/bash
# Pictures of the screens, one after the other in one browser: screens-pics.sh <steps.js> <w> <h> <name> [query] [scale]
# steps.js: parts that start with a line "//# word"; each runs in the page (async; office, screens), then a picture is taken
# as work/screens/<name>-<word>.jpg and texts that cover each other are told. The picture waits until nothing moves any more,
# except after a "word!": that one is taken in the middle of a move.
cd "$(dirname "$0")/.."; . tools/turn.sh photo; s=screens-$$; b() { agent-browser --session "$s" "$@"; }; . tools/screens-close.sh
export AGENT_BROWSER_ARGS="--mute-audio"; b open about:blank >/dev/null; b set viewport "$2" "$3" "${6:-1}" >/dev/null; [ -n "$CALM" ] && b set media reduced-motion >/dev/null; mkdir -p work/screens
b open "http://localhost:${SERVE:-4320}/${PAGE:-screens.html}?bar=0&$5" >/dev/null; for _ in $(seq 1 80); do r=$(echo 'document.body?.classList.contains("open")||document.body?.classList.contains("failed")' | b eval --stdin 2>/dev/null); [ "$r" = true ] && break; sleep 0.25; done
{ cat tools/screens-covers.js; echo '; "ok"'; } | b eval --stdin >/dev/null
awk -v d="${TMPDIR:-/tmp}/$s" 'BEGIN { system("mkdir -p " d) } /^\/\/# / { n++; f = sprintf("%s/%02d-%s.js", d, n, $2) } f { print > f }' "$1"
for f in "${TMPDIR:-/tmp}/$s"/*.js; do n=$(basename "$f" .js); n=${n#*-}; w='await still();'; case "$n" in *!) w=''; n=${n%!};; esac
  r=$({ echo '(async()=>{const pause=ms=>new Promise(r=>setTimeout(r,ms)),$=q=>document.querySelector(q),tap=q=>{const e=typeof q==="string"?$(q):q;if(!e)throw Error("nothing there: "+q);e.click()},still=()=>globalThis.still();'; cat "$f"; echo "; $w return globalThis.covers()})().then(r=>r,e=>'WRONG '+e.stack)"; } | b eval --stdin 2>&1 | cut -c1-1500); b screenshot --screenshot-format jpeg --screenshot-quality 88 "$PWD/work/screens/$4-$n.jpg" >/dev/null 2>&1; echo "$n: $r"; done
rm -rf "${TMPDIR:-/tmp}/$s"; echo 'JSON.stringify(globalThis.wrong ?? [])' | b eval --stdin 2>&1 | cut -c1-1500; b errors 2>&1 | head -8
