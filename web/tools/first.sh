#!/bin/bash
# first.sh <page/?query>... : a first visit in Chrome, with no old shaders to help. One line for every page.
cd "$(dirname "$0")/.." || exit 1; . tools/turn.sh alone
s=first-$$; b() { agent-browser --session "$s" "$@"; }; trap 'b close >/dev/null 2>&1; turn_over' EXIT; export AGENT_BROWSER_ARGS="--mute-audio"; b set viewport 1280 720 1 >/dev/null 2>&1
for p in "$@"; do node tools/first.mjs "$p"; q=; [[ $p == *\?* ]] && q="?${p#*\?}"; b open "http://localhost:4320/first-${p%%/*}.html$q" >/dev/null
echo '(async()=>{const e=performance.now()+40000;while(!globalThis.game?.ready&&!globalThis.game?.failed&&performance.now()<e)await new Promise(r=>setTimeout(r,60));return location.pathname+location.search+" "+performance.getEntriesByType("mark").map(m=>m.name+" "+Math.round(m.startTime)).join(", ")+"; shader texts "+count.all+", different "+count.different+", "+Math.round(count.code/1000)+"k"})()' | b eval --stdin; done
