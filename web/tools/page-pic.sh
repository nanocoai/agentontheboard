#!/bin/bash
# A picture of the whole page with its words and buttons. page-pic.sh <page> <script.js | -> <out.jpg> [w h] ; the script runs first (async, may use `game`)
cd "$(dirname "$0")/.."; . tools/turn.sh photo; s=pagepic-$$; b() { agent-browser --session "$s" "$@"; }; trap 'b close >/dev/null 2>&1 || true; turn_over' EXIT
export AGENT_BROWSER_ARGS="--mute-audio"; b open about:blank >/dev/null; b set viewport "${4:-1440}" "${5:-810}" >/dev/null; b open "http://localhost:${SERVE:-4320}/$1" >/dev/null
for _ in $(seq 1 60); do r=$(echo 'document.body?.classList.contains("open")||document.body?.classList.contains("failed")' | b eval --stdin 2>/dev/null); [ "$r" = true ] && break; sleep 0.3; done
# the browser keeps one picture of the canvas per task: so one more frame, alone, after a short wait
[ "$2" != - ] && { echo '(async()=>{'; cat "$2"; echo '; for (let i = 0; i < 3; i++) { await new Promise(r => setTimeout(r, 170)); game.frame(1 / 60) } })().then(()=>"ok",e=>"WRONG "+e.stack)'; } | b eval --stdin 2>&1 | cut -c1-600
sleep 0.4; b screenshot --screenshot-format jpeg --screenshot-quality 88 "$PWD/$3" 2>&1 | grep -iv "saved\|✓"; b errors 2>&1 | head -5
