#!/bin/bash
# The fitting room: all six robots, side by side, in everything one can wear (tools/fitting.js). One picture for each set of things.
#   bash web/tools/fitting.sh '[{"hat":"cap"},{"hat":"crown","back":"cape","aura":"galaxy"}]' [width height] [page, as '&gl=' or '&tier=phone'] [more, as 'CROWD=true;CLIP="walk"']
# Pictures: web/work/big/fitting-<things>.jpg. CROWD: drawn as the far crowd. CLIP: how they move. VIEWS: from which sides (in radians). ONLY: some of the robots.
here=$(cd "$(dirname "$0")" && pwd); one=$(mktemp -t fitting); trap 'rm -f "$one"' EXIT
{ echo "Object.assign(globalThis, { WORN: ${1:-[{\"hat\":\"cap\"\}]} });"; [ -n "$5" ] && echo "$5" | tr ';' '\n' | sed 's/^/globalThis./'; cat "$here/fitting.js"; } > "$one"
bash "$here/film.sh" "world/?plan=small${4:-}" "$one" "${2:-1500}" "${3:-1420}" 1
