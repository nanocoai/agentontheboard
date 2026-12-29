#!/bin/bash
# all.sh shoot | encode: every film and picture of the web page (site/), as it is there: the recordings (with a page server at SERVE), then the files.
# One after the other: each needs the whole computer. Upright cuts, for phones, are recordings of their own: the shots look at the size of the
# window. FINE: how many points are painted for one of the picture, to each side; big pictures need fewer.
cd "$(dirname "$0")" || exit 1
if [ "${1:-}" = shoot ]; then
  export LONG=300; F="globalThis.FINE = 1.5;"
  MORE="$F" ./shoot.sh house-hero 2560 1440; MORE="$F globalThis.TIP = 0.286;" ./shoot.sh house-hero 1080 1920; MORE="$F" ./shoot.sh house-places 2000 1250
  for s in house-walk house-fuel house-launch; do ./shoot.sh $s 1600 900; done; for s in house-walk house-desk house-fuel; do ./shoot.sh $s 960 1200; done; ./shoot.sh house-launch 810 1440
  ./shoot.sh house-strip 1440 1420; ./shoot.sh house-cabin 960 720
  for s in liftoff slide; do ./shoot.sh $s 1600 900; done; ./shoot.sh slide 960 1200; ./shoot.sh liftoff 810 1440
elif [ "${1:-}" = encode ]; then
  W="1440:810 1280:720" U="720:900 720:900" Z="720:1280 720:1280" B="2560:1440 2560:1440" T="1080:1920 1080:1920"
  # the house. hero and evening are one shot: the same seconds by day and in the evening
  P=1920:1080 CRF1=30 CRF2=19 ./encode.sh house-hero hero 24 264 $B; P=1920:1080 CRF1=30 CRF2=19 ./encode.sh house-hero-evening evening 24 264 $B
  CRF1=33 CRF2=21 ./encode.sh house-hero-tall hero-tall 24 264 $T; CRF1=33 CRF2=21 ./encode.sh house-hero-evening-tall evening-tall 24 264 $T
  export CRF1=43 CRF2=26; P=1600:900 ./encode.sh house-walk walk 18 378 $W; ./encode.sh house-walk-tall walk-tall 18 378 $U
  export CRF1=40 CRF2=25; ./encode.sh house-desk-tall desk 15 267 $U; P=1600:900 ./encode.sh house-fuel fuel 18 378 $W; ./encode.sh house-fuel-tall fuel-tall 18 378 $U; unset CRF1 CRF2
  P=1600:900 CRF1=44 CRF2=28 ./encode.sh house-launch launch 0 801 $W; CRF1=44 CRF2=28 ./encode.sh house-launch-tall launch-tall 0 801 $Z
  ./places.sh; ./house-strip.sh
  # the Tower
  P=1600:900 CRF1=41 CRF2=27 ./encode.sh liftoff tower 24 338 1600:900 1280:720; CRF1=44 CRF2=28 ./encode.sh liftoff-tall tower-tall 24 338 $Z
  P=1600:900 ./encode.sh slide slide 12 240 $W; ./encode.sh slide-tall slide-tall 12 240 $U
else echo "all.sh shoot | encode"; exit 1; fi
