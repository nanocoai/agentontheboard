#!/bin/bash
# calm.sh [seconds] : is this computer calm enough to measure? A page with one moving square counts its own late pictures; what is late here is not our work.
# (On a page where nothing moves the browser itself asks only 30 times a second.)
cd "$(dirname "$0")/.." || exit 1; . tools/turn.sh alone; s=calm-$$; b() { agent-browser --session "$s" "$@"; }; trap 'b close >/dev/null 2>&1; turn_over' EXIT
export AGENT_BROWSER_ARGS="--mute-audio"; b set viewport 960 540 1 >/dev/null 2>&1; wake; b open about:blank >/dev/null; sleep 1
echo '(()=>{globalThis.G=[];const c=document.body.appendChild(document.createElement("canvas")),x=c.getContext("2d");let w=performance.now(),a=w;const f=()=>{const t=performance.now();x.clearRect(0,0,300,150);x.fillRect(t/9%280,60,20,20);G.push([t-w,(t-a)/1000]);w=t;requestAnimationFrame(f)};requestAnimationFrame(f)})()' | b eval --stdin >/dev/null
for _ in $(seq 1 "${1:-30}"); do [ -d "$L" ] && touch "$L"; sleep 1; done
echo '(()=>{const l=G.slice(3).map(x=>x[0]).sort((a,b)=>a-b),q=p=>l[Math.min(l.length-1,Math.floor(l.length*p))].toFixed(1);return `one square: ${l.length} pictures, middle ${q(.5)}, 99% ${q(.99)}, worst ${q(1)}, over 34 ms: ${l.filter(d=>d>34).length} `+G.slice(3).filter(x=>x[0]>34).slice(0,12).map(x=>x[0].toFixed(0)+" ms at "+x[1].toFixed(0)+" s").join(", ")})()' | b eval --stdin
