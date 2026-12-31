#!/bin/bash
# Makes one file of every kind that sites hand out, for lab.ts. Outside the source folders, because HLS parts are
# called .ts as well.
LAB="$(dirname "$0")/../../node_modules/.cache/lab"
mkdir -p "$LAB/dash" "$LAB/hls" && cd "$LAB" || exit 1
ff() { ffmpeg -hide_banner -loglevel error -y "$@"; }
SOURCE=(-f lavfi -i testsrc2=s=1920x1080:r=30:d=8 -f lavfi -i sine=440:r=48000:d=8)
VP8=(-c:v libvpx -deadline realtime -cpu-used 8 -b:v 1M -c:a libvorbis)
VP9=(-c:v libvpx-vp9 -deadline realtime -cpu-used 8 -b:v 1M -c:a libopus)

ff "${SOURCE[@]}" -vf scale=1280:720 -c:v libopenh264 -pix_fmt yuv420p -g 60 -b:v 2M -c:a aac -metadata title=Konser single.mp4
for ext in mkv flv; do ff -i single.mp4 -c copy "single.$ext"; done
ff -i single.mp4 -c copy -f hls -hls_time 2 -hls_playlist_type vod hls/video.m3u8
ff -i single.mp4 -vn -c:a libmp3lame lagu.mp3
ff -i single.mp4 "${VP9[@]}" vp9.webm &
ff -i single.mp4 "${VP8[@]}" vp8.webm &
# H.264 refuses odd sizes and most players refuse 4:4:4
ff -i single.mp4 -t 4 -vf scale=405:721 "${VP8[@]}" odd8.webm &
ff -i single.mp4 -t 4 -vf scale=405:721,format=yuv444p "${VP9[@]}" odd444.webm &
wait
ff "${SOURCE[@]}" -filter_complex "[0:v]split=4[a][b][c][d];[a]scale=854:480[v1];[b]scale=1280:720[v2];[c]null[v3];[d]null[v4]" \
  -map "[v1]" -map "[v2]" -map "[v3]" -map "[v4]" -map 1:a -map 1:a -c:v libopenh264 -pix_fmt yuv420p -g 60 \
  -b:v:0 800k -b:v:1 2M -b:v:2 4M -c:v:3 libvpx-vp9 -deadline realtime -cpu-used 8 -b:v:3 6M \
  -c:a:0 aac -b:a:0 128k -c:a:1 libopus -b:a:1 160k -seg_duration 2 -use_template 1 -use_timeline 1 \
  -adaptation_sets "id=0,streams=0,1,2 id=1,streams=3 id=2,streams=4 id=3,streams=5" -f dash dash/video.mpd
du -sh .
