#!/bin/bash
# bake.sh <what> [rays] : traces the light of one part of the house (side0 to side3, top, ground, cap, cabin; `all` for the eight; a style or a hall by its name;
#   several in one word: "harbour hall-arcade") and leaves it in work/house-light.
#   PORT=4326 web/tools/house/bake.sh all 400        a page server must run on that port (web/tools/serve.mjs)
set -euo pipefail
cd "$(dirname "$0")/../.."; port=${PORT:-4320}; list=$1; [ "$list" = all ] && list="side0 side1 side2 side3 top ground cap cabin"
. tools/turn.sh alone
s=house-bake-$$; b() { agent-browser --session "$s" "$@"; }; trap 'b close >/dev/null 2>&1 || true; turn_over' EXIT
export AGENT_BROWSER_ARGS="--mute-audio,--use-mock-keychain,--password-store=basic" # (else macOS asks whoever sits at it for the password of its keychain)
mkdir -p work/house-light
for w in $list; do
  b open "http://localhost:$port/house/bake.html?what=$w&rays=${2:-96}" >/dev/null; ok=
  for _ in $(seq 1 60); do
    r=$(echo '(async()=>{const e=performance.now()+9000;while(!globalThis.done&&!globalThis.failed&&performance.now()<e)await new Promise(r=>setTimeout(r,100));return (globalThis.done?"DONE ":globalThis.failed?"FAILED ":"... ")+(globalThis.said??["not started"]).slice(globalThis.done||globalThis.failed?-1:-1).join(" | ")})()' | b eval --stdin 2>&1 || true)
    [ -d "$L" ] && touch "$L"; echo "$w $r" | cut -c1-700; [[ $r == *DONE* ]] && { ok=1; break; }; [[ $r == *FAILED* ]] && { b errors | head; exit 1; }
  done
  [ -n "$ok" ] || exit 1
done
ls -la work/house-light | cut -c30-
