#!/bin/bash
# SPDX-License-Identifier: Apache-2.0
# whole.sh shoot | sound | cut [tall]: the film of all the worlds with their own sounds (on the web page behind "Watch the film").
#   shoot  the launch, the journey and Cup Night picture by picture, 1920x1080, with tall 1080x1920: web/work/rec (about 1 GB each time)
#   sound  what the three play in the same seconds: web/work/rec/<shot>.webm, the same for both cuts
#   cut    words, cuts and sounds together: web/work/rec/whole[-tall].mp4 (large), and the page's files, site/film/whole[-tall].* (not in git)
# Needs PW (the folder of playwright), web/clubs/tools/try.mjs, a test office and its page (web/tools/trailer/README.md; its port in SERVE), ffmpeg.
set -eu; cd "$(dirname "$0")"; HERE=$PWD; N=${NODE:-node}; WEB=$(cd ../../.. && pwd); R=$WEB/work/rec; O=$WEB/../site/film; T=${2:-}; mkdir -p "$R" "$O"
if [ "$T" = tall ]; then W=1080 H=1920 X=-tall S1=720:1280 S2=540:960; else W=1920 H=1080 X= S1=1280:720 S2=960:540; fi
sum() { python3 -c "print(round($1, 3))"; }
# part <shot> <from> <to> <out> [<words> <from> <to>]...: seconds of a shot, with words over it
part() { local a=$2 b=$3 out=$4 in=(-framerate 30 -start_number 0 -i "$R/$1$X/%04d.jpg") n=1 g; g="[0:v]trim=$a:$b,setpts=PTS-STARTPTS,scale=$W:$H:flags=lanczos,format=yuv420p[v0]"; shift 4
  while [ $# -ge 3 ]; do in+=(-loop 1 -framerate 30 -t "$(sum "$3 + 0.1")" -i "$C/$1.png"); g="$g;[$n:v]format=rgba,fade=in:st=$2:d=0.45:alpha=1,fade=out:st=$(sum "$3 - 0.4"):d=0.4:alpha=1[c$n];[v$((n - 1))][c$n]overlay=0:0:eof_action=pass:format=auto[v$n]"; n=$((n + 1)); shift 3; done
  nice -n 5 ffmpeg -v error -y "${in[@]}" -filter_complex "$g" -map "[v$((n - 1))]" -r 30 -c:v libx264 -preset ultrafast -crf 8 -pix_fmt yuv420p -threads 4 "$out"; }
case ${1:-} in
  shoot) for s in journey cup; do SCALE=1 $N shoot.mjs $s $W $H; done; LONG=${LONG:-600} bash "$WEB/tools/trailer/shoot.sh" launch $W $H ;;
  sound) for s in launch journey cup; do TOWER=http://localhost:${SERVE:-4320} $N sound.mjs $s "$R/$s.webm"; done ;;
  cut) C=$R/words$X; mkdir -p "$C"; $N words.mjs "$C" $W $H
    part launch 0 22.2 "$C/a.mkv" a1 0.3 4.5 a2 5.6 9.9 a3 17.9 21.5 & part journey 0 23.6 "$C/b.mkv" b1 0.6 3.5 b2 4.3 8 b3 15.4 19.4 & wait
    part cup 0.6 17.6 "$C/c.mkv" c1 0.4 2.9 c2 3.7 7.4 c3 12.8 16.2 & part cup 22 31 "$C/d.mkv" & wait
    ffmpeg -v error -y -i "$R/cup$X/0929.jpg" -vf "scale=$W:$H,gblur=sigma=26" -frames:v 1 -update 1 "$C/back.png"
    ffmpeg -v error -y -loop 1 -framerate 30 -t 5.2 -i "$C/back.png" -loop 1 -framerate 30 -t 5.2 -i "$C/end.png" -filter_complex "[1:v]format=rgba,fade=in:st=0.3:d=0.6:alpha=1[e];[0:v]format=yuv420p[b];[b][e]overlay=0:0,fade=out:st=4.7:d=0.5[v]" -map "[v]" -r 30 -c:v libx264 -preset ultrafast -crf 8 -pix_fmt yuv420p "$C/e.mkv"
    # one goes over into the next in 0.7 seconds, and inside of Cup Night, where it leaves four seconds out, in half a second
    o1=$(sum "22.2 - 0.7") o2=$(sum "$o1 + 23.6 - 0.7") o3=$(sum "$o2 + 17 - 0.5") o4=$(sum "$o3 + 9 - 0.7") all=$(sum "$o4 + 5.2"); L="loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000" M="settb=1/30,fps=30"
    nice -n 5 ffmpeg -v error -y -i "$C/a.mkv" -i "$C/b.mkv" -i "$C/c.mkv" -i "$C/d.mkv" -i "$C/e.mkv" -i "$R/launch.webm" -i "$R/journey.webm" -i "$R/cup.webm" -filter_complex "
      [0:v]$M[a];[1:v]$M[b];[2:v]$M[c];[3:v]$M[d];[4:v]$M[e];[a][b]xfade=duration=0.7:offset=$o1[f];[f][c]xfade=duration=0.7:offset=$o2[g];[g][d]xfade=duration=0.5:offset=$o3[h];[h][e]xfade=duration=0.7:offset=$o4,format=yuv420p[v];
      [5:a]atrim=0:22.2,asetpts=PTS-STARTPTS,$L[p];[6:a]atrim=0:23.6,asetpts=PTS-STARTPTS,$L[q];[7:a]$L,asplit[r][s];[r]atrim=0.6:17.6,asetpts=PTS-STARTPTS[t];[s]atrim=22:35.5,asetpts=PTS-STARTPTS[u];
      [p][q]acrossfade=d=0.7[w];[w][t]acrossfade=d=0.7[x];[x][u]acrossfade=d=0.5,afade=t=in:d=0.1,afade=t=out:st=$(sum "$all - 2.2"):d=2.2[z]" -map "[v]" -map "[z]" -t "$all" -c:v libx264 -preset veryfast -crf 19 -profile:v high -c:a aac -b:a 192k -movflags +faststart -threads 6 "$R/whole$X.mp4"
    export SVT_LOG=1; nice -n 5 ffmpeg -v error -y -i "$R/whole$X.mp4" -vf "scale=$S1:flags=lanczos" -c:v libsvtav1 -preset 5 -crf "${CRF1:-54}" -g 240 -svtav1-params tune=0:lp=4 -pix_fmt yuv420p -c:a libopus -b:a 112k "$O/whole$X.webm" &
    nice -n 5 ffmpeg -v error -y -i "$R/whole$X.mp4" -vf "scale=$S2:flags=lanczos" -c:v libx264 -preset medium -crf "${CRF2:-29}" -profile:v high -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart -threads 4 "$O/whole$X.mp4" & wait
    ls -la "$R/whole$X.mp4" "$O/whole$X".* | awk '{ printf "%s %.1f MB\n", $9, $5 / 1e6 }' ;;
  *) echo "whole.sh shoot | sound | cut [tall]"; exit 1 ;;
esac
