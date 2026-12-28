#!/bin/bash
# Goes through all screens of the real page with a real mouse and real keys, and says what did not open, what covers what, where a
# press did not arrive, and which errors came: screens-walk.sh [as] [w] [h] [walk | deeds | keys | cases]. SERVE=4324: the new office
# with one person. "deeds" buys, gives, asks, answers and writes for real (tools/screens-deeds.mjs), "walk" claps, "keys" asks with the
# keyboard alone, "cases" repeats what once went wrong (WORLD=0: without the tower, in a minute). Only for test offices.
cd "$(dirname "$0")/.."; . tools/turn.sh photo; s=walk-$$; . tools/screens-close.sh
export AGENT_BROWSER_ARGS="--mute-audio"; fnm exec --using 24 -- node "tools/screens-${4:-walk}.mjs" "$s" "${1:-ada}" "${2:-1440}" "${3:-810}"
