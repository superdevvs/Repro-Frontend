#!/usr/bin/env bash
# Adds the Listing Studio video renderer to a frontend release (called by deploy.sh).
#   prepare-release.sh BUILD_DIR RELEASE_DIR APP_DIR
#
# The release gets studio-video/ with:
#   render.mjs     the renderer the backend runs (config studio_videos.render.script)
#   bundle/        the compositions the editor previews (config studio_videos.render.bundle)
#   node_modules   link to a pinned runtime with only @remotion/renderer, shared by releases
#                  with the same runtime lockfile ($STATE/runtime/<hash>)
#   chrome         link to Chrome Headless Shell inside that runtime
#   node           link to the Node this release was built with
# deploy.sh switches $APP_DIR/studio-video to it together with dist, so the server always renders
# with the compositions the site previews. Ends with a short real render; any failure stops the deploy
# before the new release goes live.
#
# $STATE (default ~/.local/share/repro-studio-video) holds the runtimes and the `enabled` marker,
# outside /var/www/frontend because the deploy wrapper mirrors the repository there with --delete.
# Only the queue worker (the deploy user) uses it. deploy.sh runs this only when $STATE/enabled
# exists (backend docs/listing-studio-videos.md, "Server setup").
set -Eeuo pipefail

build="$1"
release="$2"
app="$3"
here="$build/scripts/studio-video"
out="$release/studio-video"
lock="$here/runtime/package-lock.json"
hash="$(sha256sum "$lock" | cut -c1-16)"
state="${STUDIO_VIDEO_HOME:-$HOME/.local/share/repro-studio-video}"
runtime="$state/runtime/$hash"
started=$SECONDS

cd "$build"
npm run --silent studio-video:bundle -- --out "$build/studio-video-bundle"
test -s "$build/studio-video-bundle/index.html"

if [ ! -f "$runtime/.ready" ]; then
  echo "Installing the video renderer runtime $hash."
  rm -rf "$runtime"
  mkdir -p "$runtime"
  cp "$here/runtime/package.json" "$lock" "$runtime/"
  # cwd matters: Remotion keeps its browser download under the nearest package.json's node_modules.
  (cd "$runtime" && npm ci --omit=dev --no-audit --no-fund \
    && node --input-type=module -e "const { ensureBrowser } = await import('@remotion/renderer'); await ensureBrowser({ chromeMode: 'headless-shell', logLevel: 'warn' });")
  touch "$runtime/.ready"
fi
chrome="$(cd "$runtime" && node --input-type=module -e "const { ensureBrowser } = await import('@remotion/renderer'); const s = await ensureBrowser({ chromeMode: 'headless-shell', logLevel: 'error' }); console.log(s.path);" | tail -n 1)"
test -x "$chrome"

missing="$(ldd "$chrome" 2>/dev/null | awk '/not found/ { print $1 }' | sort -u | tr '\n' ' ')"
if [ -n "$missing" ]; then
  echo "Chrome for video rendering is missing system libraries: $missing" >&2
  echo "Install them once as root, then deploy again:" >&2
  echo "  apt-get install -y libnss3 fontconfig fonts-liberation" >&2
  exit 1
fi

mkdir -p "$out"
cp "$here/render.mjs" "$out/render.mjs"
cp -R "$build/studio-video-bundle" "$out/bundle"
ln -sfn "$runtime/node_modules" "$out/node_modules"
ln -sfn "$chrome" "$out/chrome"
ln -sfn "$(readlink -f "$(command -v node)")" "$out/node"

# Same path as a render job: a per-job copy of the bundle under --work with --assets as public/.
smoke="$(mktemp -d /tmp/repro-studio-video-smoke-XXXXXX)"
trap 'rm -rf "$smoke"' EXIT
mkdir -p "$smoke/assets"
"$out/node" "$out/render.mjs" --bundle "$out/bundle" --assets "$smoke/assets" --work "$smoke"   --props "$here/smoke-props.json" --scale 0.25 --out "$smoke/smoke.mp4" --poster-out "$smoke/poster.jpg" > "$smoke/result.json"
test -s "$smoke/smoke.mp4"
test -s "$smoke/poster.jpg"
grep -q '"ok":true' "$smoke/result.json"

# Runtimes no retained release links to are removed (releases keep the active one plus four).
if [ -d "$state/runtime" ]; then
  in_use="$(find "$app/releases" -mindepth 3 -maxdepth 3 -path '*/studio-video/node_modules' -type l -exec readlink {} \; 2>/dev/null | xargs -r -n1 dirname | sort -u)"
  for candidate in "$state/runtime"/*; do
    [ -d "$candidate" ] || continue
    [ "$candidate" = "$runtime" ] && continue
    printf '%s\n' "$in_use" | grep -qxF "$candidate" || rm -rf -- "$candidate"
  done
fi

echo "studio_video_renderer_ready:$hash:$((SECONDS - started))s"
