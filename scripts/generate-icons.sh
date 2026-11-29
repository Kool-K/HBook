# Generate PNG icons from the SVG icon
# Run once during setup or CI

# Install if needed: brew install librsvg
rsvg-convert -w 192 -h 192 public/icons/icon.svg > public/icons/icon-192.png
rsvg-convert -w 512 -h 512 public/icons/icon.svg > public/icons/icon-512.png

echo "Icons generated."
