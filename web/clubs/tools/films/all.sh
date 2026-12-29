#!/bin/bash
# SPDX-License-Identifier: Apache-2.0
# all.sh shoot | encode: the clubs' three films of the web page (site/src/media/worlds). shoot needs web/clubs/tools/try.mjs running and
# PW, the folder of playwright. The whale has an upright cut of its own for phones: the shot looks at the shape of the window.
cd "$(dirname "$0")" || exit 1; N=${NODE:-node}
if [ "${1:-}" = shoot ]; then $N shoot.mjs whale 1600 900 && $N shoot.mjs whale 960 1200 && $N shoot.mjs court 1600 1000 && $N shoot.mjs ring 1600 1000
elif [ "${1:-}" = encode ]; then export INTO=worlds; E=../../../tools/trailer/encode.sh
  P=1600:900 $E whale whale 0 300 1440:810 1280:720; $E whale-tall whale-tall 0 300 720:900 720:900; P=1200:750 $E court court 18 270 1200:750 960:600; CRF1=58 CRF2=35 P=1200:750 $E ring ring 18 288 1200:750 960:600 190
  mv ../../../../site/src/media/worlds/whale-tall.jpg ../../../work/rec/ # a preview shows the wide cut: nothing needs this one
else echo "all.sh shoot | encode"; exit 1; fi
