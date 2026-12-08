#!/bin/sh
# Regenerate the PNG/ICO icons in public/ from the site mark (public/favicon.svg, which is
# components/BrandMark.tsx with its token colours resolved). Needs rsvg-convert (librsvg) and
# Python 3 with Pillow. Run from app/: sh scripts/icons.sh
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
mark=$(sed -n '/<!-- mark -->/,/<!-- \/mark -->/p' public/favicon.svg)
# Opaque tile on the book ground (#f8efe6) for home screens; scale leaves the maskable safe zone.
tile() {
  printf '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#f8efe6"/><g transform="translate(16 16) scale(%s) translate(-16 -16.9)">%s</g></svg>' "$1" "$mark" > "$tmp/tile-$1.svg"
  echo "$tmp/tile-$1.svg"
}
rsvg-convert -w 180 -h 180 "$(tile 0.78)" -o public/apple-touch-icon.png
rsvg-convert -w 192 -h 192 "$(tile 0.78)" -o public/icon-192.png
rsvg-convert -w 512 -h 512 "$(tile 0.62)" -o public/icon-512.png
rsvg-convert -w 32 -h 32 public/favicon.svg -o "$tmp/32.png"
rsvg-convert -w 16 -h 16 public/favicon.svg -o "$tmp/16.png"
python3 -c "from PIL import Image; Image.open('$tmp/32.png').save('public/favicon.ico', sizes=[(16,16),(32,32)], append_images=[Image.open('$tmp/16.png')])"
rm -rf "$tmp"
echo "icons written to public/"
