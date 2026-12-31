#!/bin/bash
# Recreates the samples (needs ffmpeg). The sound is 440 Hz for 3 s, then 880 Hz for 3 s, so a trimmed
# result can be recognised by its pitch. Title and position must not survive a conversion.
cd "$(dirname "$0")" || exit 1
ff() { ffmpeg -hide_banner -loglevel error -y "$@"; }
ff -f lavfi -i testsrc2=s=320x180:r=10:d=6 -f lavfi -i sine=440:r=48000:d=3 -f lavfi -i sine=880:r=48000:d=3 \
  -filter_complex "[1][2]concat=n=2:v=0:a=1,aformat=channel_layouts=stereo[a]" -map 0:v -map "[a]" \
  -c:v libopenh264 -b:v 80k -pix_fmt yuv420p -c:a aac -b:a 64k -movflags +faststart \
  -metadata title=Rahasia -metadata location="-6.2+106.8/" konser.mp4
ff -i konser.mp4 -an -c copy -map_metadata -1 bisu.mp4
# A photo for the image and document tools
ff -f lavfi -i testsrc2=s=640x480 -frames:v 1 -q:v 8 -bitexact foto.jpg
