#!/bin/bash
# film.sh <page?query> <script.js> [w h scale] : a film in hand-made time. The page stands still (?still&film), the script moves it:
# step(n, input), await pic(name), and at the end await done(name) puts all pictures on one sheet into work/<name>.jpg, and `notes` into <name>.txt.
# It starts the script and then asks now and then whether it is done: one long question would be asked twice by the browser tool.
cd "$(dirname "$0")/.." || exit 1; page=$1 script=$2 w=${3:-1440} h=${4:-810} scale=${5:-1}
. tools/turn.sh photo; s=film-$$; b() { agent-browser --session "$s" "$@"; }; trap 'b close >/dev/null 2>&1; turn_over' EXIT
export AGENT_BROWSER_ARGS="--mute-audio"
case $page in *\?*) page="$page&still&film&x=";; *) page="$page?still&film&x=";; esac
b set viewport "$w" "$h" "$scale" >/dev/null 2>&1; b open "http://localhost:${SERVE:-4320}/$page" >/dev/null
for _ in $(seq 1 90); do r=$(echo 'globalThis.game?.ready?"ready":globalThis.game?.failed?"FAILED "+game.failed:"no"' | b eval --stdin 2>/dev/null); [[ $r == *ready* || $r == *FAILED* ]] && break; sleep 0.4; done
[[ $r == *ready* ]] || { echo "the page does not start: $r"; b errors | head -5; exit 1; }
{ cat tools/lib/film.js; echo '(async()=>{'; cat "$script"; echo '})().catch(e=>{globalThis.filmDone="FAILED "+e.stack});"started"'; } | b eval --stdin | grep -v started
for _ in $(seq 1 "${LONG:-240}"); do r=$(echo 'String(globalThis.filmDone??"")' | b eval --stdin 2>/dev/null); [ "$r" != '""' ] && [ -n "$r" ] && break; sleep 1; done; echo "film: $r"
b errors | sort | uniq -c | head -5; b console 2>/dev/null | grep -i -E "error|warn" | sort | uniq -c | sort -rn | head -5 || true
