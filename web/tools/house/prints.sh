#!/bin/bash
# prints.sh : paints print.js into public/assets/house/prints.webp (screens, menu, clock, cloth).   PORT=4326 web/tools/house/prints.sh
set -euo pipefail
cd "$(dirname "$0")/../.."; port=${PORT:-4320}; . tools/turn.sh photo
s=house-prints-$$; b() { agent-browser --session "$s" "$@"; }; trap 'b close >/dev/null 2>&1 || true; turn_over' EXIT
mkdir -p work/house-light public/assets/house; b open "http://localhost:$port/house/prints.html" >/dev/null
echo '(async()=>{const e=performance.now()+20000;while(!globalThis.done&&performance.now()<e)await new Promise(r=>setTimeout(r,60));return globalThis.done??"it did not paint"})()' | b eval --stdin
[ -s work/house-light/prints.webp ] && mv work/house-light/prints.webp public/assets/house/prints.webp && ls -la public/assets/house/prints.webp | cut -c30-
