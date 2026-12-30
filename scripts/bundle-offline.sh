#!/usr/bin/env bash
# Pull the latest Hullander28/parlor game, build it, compress JPG art, and
# write a self-contained copy into ./parlor so Paragon Aftercare can run offline.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/parlor"
CACHE="${PARLOR_CACHE:-$ROOT/.cache/parlor-src}"
REPO="${PARLOR_REPO:-https://github.com/Hullander28/parlor.git}"
REF="${PARLOR_REF:-main}"
QUALITY="${JPEG_QUALITY:-78}"
KEEP_CACHE="${KEEP_PARLOR_CACHE:-1}"

need() {
  command -v "$1" >/dev/null 2>&1 || { echo "Missing required tool: $1" >&2; exit 1; }
}

need git
need npm
need python3

if ! python3 -c "from PIL import Image" >/dev/null 2>&1; then
  echo "Pillow is required to compress JPG art. Install with: python3 -m pip install pillow" >&2
  exit 1
fi

echo "==> Fetching Paragon Parlor ($REPO @ $REF)"
mkdir -p "$(dirname "$CACHE")"
if [[ -d "$CACHE/.git" ]]; then
  git -C "$CACHE" remote set-url origin "$REPO"
  git -C "$CACHE" fetch --depth 1 origin "$REF"
  git -C "$CACHE" checkout -q --force FETCH_HEAD
else
  rm -rf "$CACHE"
  git clone --depth 1 --branch "$REF" "$REPO" "$CACHE"
fi

echo "==> Building Parlor"
(
  cd "$CACHE"
  if [[ -f package-lock.json ]]; then
    npm ci --no-fund --no-audit
  else
    npm install --no-fund --no-audit
  fi
  npm run build
)

if [[ ! -f "$CACHE/dist/index.html" ]]; then
  echo "Parlor build did not produce dist/index.html" >&2
  exit 1
fi

PARLOR_SHA="$(git -C "$CACHE" rev-parse HEAD)"
echo "==> Copying build $PARLOR_SHA into $DEST"
rm -rf "$DEST"
mkdir -p "$DEST"
# Ship the playable game only. Skip Parlor's own privacy page (external policy links),
# source maps, Parlor's service worker, and Parlor's ads/IAP scripts. Aftercare is a
# free app with no ads or purchases, and it owns offline caching for the embedded
# game so two workers cannot fight over scope or delete each other's caches.
python3 - "$CACHE/dist" "$DEST" "$PARLOR_SHA" <<'PY'
import os, re, shutil, sys
src, dest, sha = sys.argv[1], sys.argv[2], sys.argv[3]
skip_names = {
    "privacy.html",
    "sw.js",
    ".DS_Store",
    "mobile-monetization.js",
    "mobile-monetization-config.js",
}
skip_suffixes = (".map",)
for root, dirs, files in os.walk(src):
    rel = os.path.relpath(root, src)
    out_dir = dest if rel == "." else os.path.join(dest, rel)
    os.makedirs(out_dir, exist_ok=True)
    for name in files:
        if name in skip_names or name.endswith(skip_suffixes):
            continue
        shutil.copy2(os.path.join(root, name), os.path.join(out_dir, name))

index = os.path.join(dest, "index.html")
html = open(index, encoding="utf-8").read()
html = re.sub(
    r'\s*<script[^>]+src=["\'][^"\']*mobile-monetization(?:-config)?\.js["\'][^>]*>\s*</script>',
    "",
    html,
    flags=re.I,
)
guard = """<script>
/* Aftercare embed: do not register Parlor's service worker. The parent app caches ./parlor/. */
(function () {
  if (!('serviceWorker' in navigator)) return;
  var register = navigator.serviceWorker.register.bind(navigator.serviceWorker);
  navigator.serviceWorker.register = function (url, opts) {
    if (String(url || '').indexOf('sw.js') !== -1) return Promise.resolve(null);
    return register(url, opts);
  };
  navigator.serviceWorker.getRegistrations().then(function (regs) {
    regs.forEach(function (reg) {
      var worker = reg.active || reg.waiting || reg.installing;
      var script = worker && worker.scriptURL || '';
      if (script.indexOf('/parlor/sw.js') !== -1) reg.unregister();
    });
  }).catch(function () {});
})();
</script>
"""
if "Aftercare embed: do not register Parlor's service worker" not in html:
    if "<head>" in html:
        html = html.replace("<head>", "<head>\n" + guard, 1)
    else:
        html = guard + html
open(index, "w", encoding="utf-8").write(html)
open(os.path.join(dest, "SOURCE"), "w", encoding="utf-8").write(sha + "\n")
PY

echo "==> Compressing JPG art at quality $QUALITY"
python3 - "$DEST" "$QUALITY" <<'PY'
import io, sys
from pathlib import Path
from PIL import Image

dest = Path(sys.argv[1])
quality = int(sys.argv[2])
before = after = 0
changed = 0
for path in sorted(dest.rglob("*")):
    if path.suffix.lower() not in {".jpg", ".jpeg"}:
        continue
    raw = path.read_bytes()
    before += len(raw)
    im = Image.open(path)
    if im.mode not in ("RGB", "L"):
        im = im.convert("RGB")
    buf = io.BytesIO()
    save_kw = {"format": "JPEG", "quality": quality, "optimize": True, "progressive": True}
    im.save(buf, **save_kw)
    data = buf.getvalue()
    if len(data) < len(raw):
        path.write_bytes(data)
        after += len(data)
        changed += 1
    else:
        after += len(raw)
saved = before - after
pct = (saved / before * 100) if before else 0
print(f"All JPGs: {before} -> {after} bytes ({pct:.1f}% smaller, {changed} files rewritten)")
art_dir = dest / "assets"
art_after = sum(p.stat().st_size for p in art_dir.glob("*.jpg")) if art_dir.is_dir() else 0
print(f"Art folder after compress: {art_after} bytes")
PY

echo "==> Writing parlor/precache.json"
python3 - "$DEST" <<'PY'
import json, os, sys
dest = sys.argv[1]
files = []
for root, dirs, names in os.walk(dest):
    dirs.sort()
    for name in sorted(names):
        if name == "precache.json":
            continue
        rel = os.path.relpath(os.path.join(root, name), dest).replace(os.sep, "/")
        files.append("./parlor/" + rel)
source = ""
source_path = os.path.join(dest, "SOURCE")
if os.path.isfile(source_path):
    source = open(source_path, encoding="utf-8").read().strip()
payload = {"generatedFrom": "Hullander28/parlor", "commit": source, "files": files}
with open(os.path.join(dest, "precache.json"), "w", encoding="utf-8") as f:
    json.dump(payload, f, indent=2)
    f.write("\n")
print(f"{len(files)} parlor files listed for offline cache")
PY

echo "==> Verifying local assets and external URLs"
python3 - "$DEST" "$CACHE" <<'PY'
import json, os, re, sys
from pathlib import Path
from urllib.parse import unquote, urlparse

dest = Path(sys.argv[1])
src = Path(sys.argv[2])
errors = []

# Expected game art from Parlor source when available.
asset_files = []
data_ts = src / "src" / "data.ts"
if data_ts.exists():
    text = data_ts.read_text(encoding="utf-8")
    asset_files = re.findall(r"file: '([^']+\.jpg)'", text)
    asset_files += re.findall(r"'((?:bg_lobby|arm_canvas|back_canvas|leg_canvas|client_[a-z]+)\.jpg)'", text)
    asset_files = sorted(set(asset_files))

for name in asset_files:
    path = dest / "assets" / name
    if not path.is_file():
        errors.append(f"missing art asset: assets/{name}")

# Collect local references from HTML/CSS/JS/manifest.
ref_re = re.compile(
    r"""(?:src|href)=["']([^"']+)["']|url\(([^)]+)\)|["'](\./[^"']+)["']|["'](assets/[^"']+)["']""",
    re.I,
)
text_exts = {".html", ".css", ".js", ".webmanifest", ".svg", ".json"}
allowed_url_prefixes = (
    "http://www.w3.org/",
    "https://www.w3.org/",
    "https://react.dev/errors/",
)
external = []

def resolve_ref(base: Path, ref: str) -> Path | None:
    ref = ref.strip().strip("\"'")
    if not ref or ref.startswith(("data:", "blob:", "mailto:", "tel:", "#")):
        return None
    parsed = urlparse(ref)
    if parsed.scheme in {"http", "https"}:
        return None
    path = unquote(parsed.path)
    if path.startswith("/"):
        return dest / path.lstrip("/")
    return (base.parent / path).resolve()

for path in dest.rglob("*"):
    if not path.is_file() or path.suffix.lower() not in text_exts:
        continue
    try:
        text = path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        continue
    for match in re.finditer(r"https?://[^\s\"'<>)]+", text):
        url = match.group(0).rstrip(".,;")
        if url.startswith(allowed_url_prefixes):
            continue
        external.append(f"{path.relative_to(dest)}: {url}")
    if path.name == "precache.json":
        continue
    if path.suffix.lower() in {".html", ".css", ".webmanifest", ".json"}:
        for m in ref_re.finditer(text):
            ref = next(g for g in m.groups() if g)
            target = resolve_ref(path, ref)
            if target is None:
                continue
            try:
                target.relative_to(dest.resolve())
            except ValueError:
                errors.append(f"{path.relative_to(dest)} references path outside parlor/: {ref}")
                continue
            if not target.exists():
                errors.append(f"{path.relative_to(dest)} missing asset: {ref}")

# Built JS loads art as ./assets/<file>. Confirm every jpg on disk is a real JPEG.
for jpg in dest.rglob("*.jpg"):
    header = jpg.read_bytes()[:3]
    if header != b"\xff\xd8\xff":
        errors.append(f"not a JPEG: {jpg.relative_to(dest)}")

index = dest / "index.html"
if not index.is_file():
    errors.append("missing parlor/index.html")
else:
    html = index.read_text(encoding="utf-8")
    if "https://hullander28.github.io/parlor" in html:
        errors.append("parlor/index.html still points at the remote GitHub Pages URL")
    if "Aftercare embed: do not register Parlor's service worker" not in html:
        errors.append("parlor/index.html is missing the Aftercare service-worker embed guard")
    if "mobile-monetization" in html:
        errors.append("parlor/index.html still loads Parlor monetization scripts")

if (dest / "sw.js").exists():
    errors.append("parlor/sw.js must not ship inside Aftercare; it would overlap the parent service worker")
for monetization_name in ("mobile-monetization.js", "mobile-monetization-config.js"):
    if (dest / monetization_name).exists():
        errors.append(f"parlor/{monetization_name} must not ship inside Aftercare")
for path in dest.rglob("*"):
    if not path.is_file() or path.suffix.lower() not in {".html", ".js", ".css"}:
        continue
    try:
        text = path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        continue
    if "Remove Ads" in text or "Restore Purchases" in text or "CrucibleMonetization" in text:
        # The compiled game may mention CrucibleMonetization while probing for an optional native bridge.
        if path.name.startswith("index-") and path.suffix == ".js" and "Remove Ads" not in text and "Restore Purchases" not in text:
            continue
        errors.append(f"{path.relative_to(dest)} still contains ads or purchase UI")

precache = dest / "precache.json"
if not precache.is_file():
    errors.append("missing parlor/precache.json")
else:
    listed = json.loads(precache.read_text(encoding="utf-8")).get("files") or []
    for item in listed:
        rel = item[len("./parlor/"):] if item.startswith("./parlor/") else item
        if not (dest / rel).is_file():
            errors.append(f"precache lists missing file: {item}")

if external:
    errors.append("external URLs found:\n  " + "\n  ".join(external))

art_dir = dest / "assets"
art_bytes = sum(p.stat().st_size for p in art_dir.glob("*.jpg")) if art_dir.is_dir() else 0
# Original Parlor art folder is about 7.6 MB; quality ~78 should land near 40% smaller.
if art_bytes > 4_800_000:
    errors.append(f"art folder is still {art_bytes} bytes; expected about 40% smaller than ~7.6 MB")
total = sum(p.stat().st_size for p in dest.rglob("*") if p.is_file())
if errors:
    print("Verification failed:", file=sys.stderr)
    for err in errors:
        print(" -", err, file=sys.stderr)
    sys.exit(1)
print(f"Verified {sum(1 for p in dest.rglob('*') if p.is_file())} files, {total} bytes total, art folder {art_bytes} bytes")
print("No missing local assets or unexpected external URLs.")
PY

if [[ "$KEEP_CACHE" != "1" ]]; then
  rm -rf "$CACHE"
fi

echo "==> Parlor is bundled at $DEST"
echo "Open the Aftercare Parlor tab to load ./parlor/index.html with no network."
