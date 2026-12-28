#!/bin/bash
# why.sh <page?query> : opens the page without a window and says what is wrong with it: errors, warnings, the words on the page.
cd "$(dirname "$0")/.." || exit 1; . tools/turn.sh photo; s=why-$$; b() { agent-browser --session "$s" "$@"; }; trap 'b close >/dev/null 2>&1; turn_over' EXIT
export AGENT_BROWSER_ARGS="--mute-audio"; b set viewport 960 540 1 >/dev/null 2>&1; b open "http://localhost:${SERVE:-4320}/$1" >/dev/null
for _ in $(seq 1 "${WAIT:-40}"); do r=$(echo 'JSON.stringify({ready:!!globalThis.game?.ready,failed:String(globalThis.game?.failed??""),oops:document.querySelector("#oops")?.innerText??"",words:document.body.innerText.slice(0,200)})' | b eval --stdin 2>/dev/null); case $r in *'ready\":true'*|*'failed\":\"'[^\\]*) break;; esac; sleep 0.4; done
echo "$r"; b errors | sort | uniq -c | head -8; b console 2>/dev/null | grep -v "^$" | sort | uniq -c | sort -rn | head -12
