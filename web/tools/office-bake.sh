#!/bin/bash
# office-bake.sh [rays] [draft] : traces the light of all kinds of rooms of the tower (public/office/build.js) and puts it where the page looks for it.
#   With `draft` it takes the rooms of work/draft (tools/market.sh) and leaves their light there, so that the real page does not notice.
set -euo pipefail
cd "$(dirname "$0")/.."; rm -rf work/light; s=office-bake-$$; b() { agent-browser --session "$s" "$@"; }
. tools/turn.sh alone; trap 'b close >/dev/null 2>&1 || true; turn_over' EXIT; L=/tmp/agent-office-look.lock
export AGENT_BROWSER_ARGS="--mute-audio"; mkdir -p public/assets/light
page=office-bake.html to=public/assets/light; [ "${2:-}" = draft ] && page=draft/bake.html to=work/draft/assets/light
b open "http://localhost:4320/$page?rays=${1:-96}" >/dev/null; ok=
for _ in $(seq 1 40); do
  r=$(echo '(async()=>{const e=performance.now()+9000;while(!globalThis.done&&!globalThis.failed&&performance.now()<e)await new Promise(r=>setTimeout(r,100));return (globalThis.done?"DONE ":globalThis.failed?"FAILED ":"... ")+(globalThis.said??["not started"]).slice(globalThis.done||globalThis.failed?-30:-1).join(" | ")})()' | b eval --stdin 2>&1 || true)
  [ -d "$L" ] && touch "$L"; echo "$r" | cut -c1-1500; [[ $r == *DONE* ]] && { ok=1; break; }; [[ $r == *FAILED* ]] && { b errors | head; exit 1; }
done
[ -n "$ok" ] && [ -f work/light/rooms.json ] || exit 1; mkdir -p "$to"; for d in far near phone rooms.json; do rm -rf "${to:?}/$d"; mv "work/light/$d" "$to/"; done
du -sh "$to"/* | sed "s#$to/##"
