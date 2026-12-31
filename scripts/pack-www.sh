#!/usr/bin/env bash
# Copy shippable web assets into www/ for Capacitor iOS/Android packaging.
# Developer files such as README.md, scripts/, and git metadata stay out of the app bundle.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="${1:-$ROOT/www}"

rm -rf "$DEST"
mkdir -p "$DEST"

copy_file() {
  local src="$1"
  if [[ -f "$ROOT/$src" ]]; then
    mkdir -p "$DEST/$(dirname "$src")"
    cp "$ROOT/$src" "$DEST/$src"
  fi
}

copy_dir() {
  local src="$1"
  if [[ -d "$ROOT/$src" ]]; then
    mkdir -p "$DEST/$src"
    cp -R "$ROOT/$src/." "$DEST/$src/"
  fi
}

copy_file index.html
copy_file app.js
copy_file styles.css
copy_file sw.js
copy_file manifest.webmanifest
copy_file privacy.html
copy_file support.html
copy_dir icons
copy_dir fonts
copy_dir vendor
copy_dir parlor

# Guard: developer docs must never land in the native web-asset bundle.
if [[ -e "$DEST/README.md" || -e "$DEST/scripts" || -e "$DEST/.git" ]]; then
  echo "pack-www.sh refused to ship developer files" >&2
  exit 1
fi

# Guard: Aftercare is free with no ads or purchases. Parlor's monetization scripts
# must not ship in the native bundle, including after a fresh parlor/ rebuild.
if [[ -e "$DEST/parlor/mobile-monetization.js" || -e "$DEST/parlor/mobile-monetization-config.js" ]]; then
  echo "pack-www.sh refused to ship Parlor monetization scripts" >&2
  exit 1
fi
if [[ -f "$DEST/parlor/index.html" ]] && grep -q "mobile-monetization" "$DEST/parlor/index.html"; then
  echo "pack-www.sh refused to ship parlor/index.html that still loads monetization scripts" >&2
  exit 1
fi

echo "Packed web assets into $DEST"
echo "Excluded: README.md, scripts/, .git/, .gitignore, .cache/, and other developer files."
