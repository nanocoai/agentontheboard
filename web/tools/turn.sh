# turn.sh : whose turn it is at the graphics card. Source it:
#   . tools/turn.sh photo    photographs: up to three next to each other, never next to a measurement
#   . tools/turn.sh alone    measuring time, real play: waits until nobody else works
L=/tmp/agent-office-look.lock; P=/tmp/agent-office-photo; mkdir -p "$P"; [ -f "$L" ] && rm -f "$L"
photographers() { local n=0 f; for f in "$P"/*; do [ -e "$f" ] || continue; if kill -0 "${f##*/}" 2>/dev/null; then n=$((n + 1)); else rm -f "$f"; fi; done; echo $n; }
mine=; for _ in $(seq 1 ${WAIT:-280}); do mkdir "$L" 2>/dev/null && mine=1 && break; [ -n "$(find "$L" -maxdepth 0 -mmin +2 2>/dev/null)" ] && rmdir "$L" 2>/dev/null; sleep 0.5; done
[ -n "$mine" ] || { echo "another test browser was busy all the time, try again"; exit 1; }
if [ "$1" = photo ]; then while [ "$(photographers)" -ge 3 ]; do touch "$L"; sleep 0.4; done; touch "$P/$$"; rmdir "$L"; turn_over() { rm -f "$P/$$"; }
else while [ "$(photographers)" -gt 0 ]; do touch "$L"; sleep 0.4; done; turn_over() { rmdir "$L" 2>/dev/null; }; fi
trap turn_over EXIT
# In half of its starts a new test browser shows nothing, or one picture a second, until it is 8.4 s old, also with an empty page. `wake` opens the start page and waits for its first picture, so that no measurement sees that.
wake() { b open "http://localhost:${SERVE:-4320}/empty.html" >/dev/null; echo '(async()=>{const e=performance.now()+12000;while(!performance.getEntriesByName("first-contentful-paint")[0]&&performance.now()<e)await new Promise(r=>setTimeout(r,60));await new Promise(r=>setTimeout(r,300));return 1})()' | b eval --stdin >/dev/null; [ -d "$L" ] && touch "$L"; return 0; }
# ALSO=<file.js> runs beside the play; `also` starts it, `said` prints what it found.
also() { [ -z "${ALSO:-}" ] || b eval --stdin < "$ALSO" >/dev/null; }
said() { [ -z "${ALSO:-}" ] || echo '[...(globalThis.overlaps??[])].map(([k,v])=>k+"  "+v.size+", first after "+v.from+" s, "+v.times+" times").join("\n")||"nothing covers anything"' | b eval --stdin | python3 -I -c 'import sys,json; print("covered:\n" + json.loads(sys.stdin.read()))'; }
