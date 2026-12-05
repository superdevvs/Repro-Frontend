#!/usr/bin/env bash
# One-time server setup for the Listing Studio video renderer. Run as the deploy user, after a
# frontend deploy that contains this script:
#   bash /var/www/frontend/scripts/studio-video/setup-server.sh            check and switch on
#   bash /var/www/frontend/scripts/studio-video/setup-server.sh --check    check only
#   bash /var/www/frontend/scripts/studio-video/setup-server.sh --disable  stop building it
# Switching on only creates the marker deploy.sh looks for; the next frontend deploy installs the
# renderer runtime and Chrome, builds the bundle and links /var/www/frontend/studio-video.
set -Eeuo pipefail

state="${STUDIO_VIDEO_HOME:-$HOME/.local/share/repro-studio-video}"
app="${APP_DIR:-/var/www/frontend}"
mode="${1:-}"

if [ "$mode" = "--disable" ]; then
  rm -f "$state/enabled"
  echo "Video renderer builds are off. /var/www/frontend/studio-video keeps the last renderer until removed."
  exit 0
fi

# Chrome Headless Shell links directly against glibc, expat and NSS only; NSS is the part minimal
# servers lack. fontconfig is what Chrome finds fallback fonts with.
needed=(libnss3.so libnssutil3.so libnspr4.so libfontconfig.so.1)
# ldconfig -p lines look like "<tab>libnss3.so (libc6,x86-64) => /lib/...": the name is field 1.
known="$( (/sbin/ldconfig -p 2>/dev/null || ldconfig -p) | awk '{ print $1 }')"
missing=()
for lib in "${needed[@]}"; do
  grep -qxF "$lib" <<<"$known" || missing+=("$lib")
done

problems=0
if [ "${#missing[@]}" -gt 0 ]; then
  problems=1
  echo "Missing system libraries for Chrome: ${missing[*]}"
  echo "Install them once as root:"
  echo "  apt-get install -y libnss3 fontconfig fonts-liberation"
else
  echo "System libraries for Chrome: present."
fi
fonts="$(fc-list 2>/dev/null | wc -l)"
if [ "${fonts:-0}" -eq 0 ]; then
  problems=1
  echo "No fonts are installed, so video text would not render. Install: apt-get install -y fontconfig fonts-liberation"
else
  echo "Fonts installed: $fonts."
fi

export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [ -s "$NVM_DIR/nvm.sh" ] && [ -f "$app/.nvmrc" ]; then
  echo "Node for builds: $(tr -d '\r\n' < "$app/.nvmrc") via nvm (the release links the exact binary)."
else
  problems=1
  echo "nvm or $app/.nvmrc is missing; the frontend deploy needs both."
fi

free_mb="$(df -Pm "$HOME" | awk 'NR == 2 { print $4 }')"
echo "Free space for the runtime (about 400 MB per renderer version): ${free_mb} MB."
if [ "${free_mb:-0}" -lt 2048 ]; then
  problems=1
  echo "Less than 2 GB free; clear space first."
fi

if [ "$mode" = "--check" ]; then
  exit "$problems"
fi
if [ "$problems" -ne 0 ]; then
  echo "Not switched on. Fix the items above and run this again."
  exit 1
fi

mkdir -p "$state"
date -u +%Y-%m-%dT%H:%M:%SZ > "$state/enabled"
cat <<EOF
Video renderer builds are on. Next:
  1. Deploy the frontend. It installs the renderer and Chrome into $state/runtime, does a short
     test render and links $app/studio-video. A failure stops that deploy before it goes live.
  2. Add to the backend .env, then run: php artisan config:cache
       STUDIO_VIDEOS_NODE=$app/studio-video/node
       STUDIO_VIDEOS_RENDER_SCRIPT=$app/studio-video/render.mjs
       STUDIO_VIDEOS_BUNDLE=$app/studio-video/bundle
  3. Check it end to end as the queue worker would: php artisan studio-videos:check-renderer
EOF
