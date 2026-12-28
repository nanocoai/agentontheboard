#!/bin/bash
# all.sh shoot | encode: every film of the web page (site/), as it is there: the recordings (with a page server at SERVE), then the files.
# Upright cuts, for phones, are recordings of their own: the shots look at the size of the window. Their .jpg is not used.
cd "$(dirname "$0")" || exit 1
if [ "${1:-}" = shoot ]; then
  for s in liftoff arrive desk fuel slide hole launch; do ./shoot.sh $s 1600 900; done; ./shoot.sh grow 1600 900 "&plan=huge"; ./shoot.sh places 2000 1250
  for s in arrive desk fuel slide; do ./shoot.sh $s 960 1200; done; ./shoot.sh grow 960 1200 "&plan=huge"; for s in liftoff hole launch; do ./shoot.sh $s 810 1440; done
elif [ "${1:-}" = encode ]; then
  W="1440:810 1280:720" U="720:900 720:900" Z="720:1280 720:1280"; export P=1600:900
  CRF1=41 CRF2=27 ./encode.sh liftoff hero 24 338 1600:900 1280:720; ./encode.sh arrive walk 18 285 $W; ./encode.sh fuel fuel 18 360 $W; ./encode.sh slide slide 12 240 $W
  ./encode.sh grow grow 21 270 $W; ./encode.sh hole hole 24 330 $W; ./encode.sh launch launch 0 828 $W; unset P
  CRF1=44 CRF2=28 ./encode.sh liftoff-tall hero-tall 24 338 $Z; ./encode.sh arrive-tall walk-tall 18 285 $U; CRF1=48 CRF2=29 ./encode.sh desk-tall desk 15 252 $U 166
  ./encode.sh fuel-tall fuel-tall 18 360 $U; ./encode.sh slide-tall slide-tall 12 240 $U; ./encode.sh grow-tall grow-tall 21 270 $U; ./encode.sh hole-tall hole-tall 24 330 $Z; ./encode.sh launch-tall launch-tall 0 828 $Z
else echo "all.sh shoot | encode"; exit 1; fi
