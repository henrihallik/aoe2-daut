#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"
RMS_SOURCE="$ROOT_DIR/The Lord.rms"
RMS_RELEASE="$DIST_DIR/The-Lord-Garrison-2026-v0.3.4.rms"
ARCHIVE="$DIST_DIR/The-Lord-Garrison-2026-v0.3.4.zip"
SCREENSHOT_DIR="$ROOT_DIR/submission/screenshots"
SCREENSHOTS=(
    "$SCREENSHOT_DIR/01-minimap-overview.png"
    "$SCREENSHOT_DIR/02-full-map-overview.png"
    "$SCREENSHOT_DIR/03-home-island.png"
    "$SCREENSHOT_DIR/04-hybrid-routes.png"
)

node "$ROOT_DIR/tools/validate-rms.mjs"

for screenshot in "${SCREENSHOTS[@]}"; do
    if [[ ! -s "$screenshot" ]]; then
        printf 'Missing required in-game screenshot: %s\n' "$screenshot" >&2
        exit 1
    fi
    if [[ "$(file -b --mime-type "$screenshot")" != "image/png" ]]; then
        printf 'Required screenshot is not a PNG: %s\n' "$screenshot" >&2
        exit 1
    fi
done

mkdir -p "$DIST_DIR"
cp "$RMS_SOURCE" "$RMS_RELEASE"

zip -j -X -FS "$ARCHIVE" \
    "$RMS_SOURCE" \
    "$ROOT_DIR/submission/discord-submission.txt" \
    "${SCREENSHOTS[@]}"

unzip -t "$ARCHIVE"
printf 'Built %s\n' "$RMS_RELEASE"
printf 'Built %s\n' "$ARCHIVE"
