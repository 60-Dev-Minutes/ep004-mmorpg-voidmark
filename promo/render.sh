#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

if [ -z "${FRAMES:-}" ]; then
  FRAMES=$(mktemp -d "${TMPDIR:-/tmp}/voidmark-promo.XXXXXXXX")
  trap 'rm -rf "$FRAMES"' EXIT
fi
export FRAMES

if [ "${ENCODE_ONLY:-0}" != 1 ]; then
  MODE=master VERTICAL=0 node promo/capture.cjs
  MODE=master VERTICAL=1 node promo/capture.cjs
fi
node promo/score.cjs "$FRAMES/score.raw" "$FRAMES/short.raw"

encode() {
  ffmpeg -hide_banner -loglevel error -y -framerate 30 -i "$FRAMES/$1%04d.jpg" \
    -f f32le -ar 48000 -ac 2 -i "$FRAMES/$2.raw" -map 0:v -map 1:a \
    -vf 'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709:flags=lanczos,format=yuv420p,setsar=1' \
    -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
    -c:v libx264 -crf 16 -preset medium -profile:v high -level:v 4.1 -g 60 \
    -c:a aac -b:a 192k -ar 48000 -movflags +faststart -metadata title="$3" "$4"
}
encode f score "Voidmark | Private Alpha Trailer" promo/Voidmark-Trailer.mp4
encode v short "Voidmark | Vertical Teaser" promo/Voidmark-Vertical.mp4
