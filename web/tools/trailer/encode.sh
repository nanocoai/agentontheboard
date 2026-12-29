#!/bin/bash
# encode.sh <shot> <name> <fade> <frames> <webm size> <mp4 size> [first frame]: the pictures of one shot as <name>.webm (AV1), <name>.mp4 (H.264),
# <name>.webp and <name>.jpg (its first picture; <name>-tall, a cut for phones, has no .jpg: no page uses it) in site/src/media/films. fade: over how many pictures the end goes over into the
# beginning, so that the film goes round without a jump (0: it plays once). first frame: where a film that goes round begins.
# The colours are the ones of the pictures, to one step: a film can lie on the plain colour of the page without an edge.
# INTO: another folder of site/src/media. CRF1 and CRF2 say how small: 51 (AV1) and 31 (H.264) for rooms full of things, 41 and 27 for a wide sky.
set -eu; cd "$(dirname "$0")/../.."; S=work/rec/$1 N=$2 X=$3 L=$4 V=$5 H=$6 K=${7:-0}; O=../site/src/media/${INTO:-films}; mkdir -p "$O"; T=work/rec/$N.mkv; export SVT_LOG=1
A=accurate_rnd+full_chroma_int+full_chroma_inp; C=scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv:flags=$A+bicubic,format=yuv420p B=(-color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709)
if [ "$X" -gt 0 ]; then F="[0]trim=start_frame=$X:end_frame=$L,setpts=PTS-STARTPTS[a];[0]trim=start_frame=0:end_frame=$X,setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=$(python3 -c "print($X/30)"):offset=$(python3 -c "print(($L-2*$X)/30)"),$C[v]"; else F="[0]trim=start_frame=0:end_frame=$L,setpts=PTS-STARTPTS,$C[v]"; fi
nice -n 5 ffmpeg -v error -y -framerate 30 -i "$S/%04d.jpg" -filter_complex "$F" -map '[v]' "${B[@]}" -c:v libx264 -preset ultrafast -crf 3 -threads 4 "$T"
if [ "$K" -gt 0 ]; then G="[0]split[x][y];[x]trim=start_frame=$K,setpts=PTS-STARTPTS[a];[y]trim=end_frame=$K,setpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=1"; else G="[0]null"; fi
nice -n 5 ffmpeg -v error -y -i "$T" -an -filter_complex "$G,scale=$V:flags=lanczos+$A[v]" -map '[v]' "${B[@]}" -c:v libsvtav1 -preset 4 -crf "${CRF1:-51}" -g 240 -svtav1-params tune=0:lp=4 "$O/$N.webm" &
nice -n 5 ffmpeg -v error -y -i "$T" -an -filter_complex "$G,scale=$H:flags=lanczos+$A[v]" -map '[v]' "${B[@]}" -c:v libx264 -preset slow -crf "${CRF2:-31}" -profile:v high -pix_fmt yuv420p -movflags +faststart -threads 4 "$O/$N.mp4" & wait
ffmpeg -v error -y -i "$T" -vf "select=eq(n\\,$K),scale=${P:-$V}:flags=lanczos+$A:in_color_matrix=bt709:in_range=tv:out_range=full,format=rgb24" -frames:v 1 "work/rec/$N.png"; cwebp -quiet -q 80 "work/rec/$N.png" -o "$O/$N.webp"; [[ "$N" == *-tall ]] || ffmpeg -v error -y -i "work/rec/$N.png" -q:v 4 "$O/$N.jpg"
ls -la "$O/$N".* | awk '{ printf "%s %d KB\n", $9, $5 / 1024 }'
