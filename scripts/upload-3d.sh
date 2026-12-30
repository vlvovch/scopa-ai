#!/bin/sh
# Uploads the 3D test version (dist-3d/, npm run build:3d) into the folder 3d
# of the live Scopa site. Usage, with the docroot of playscopa.net:
#
#   sh scripts/upload-3d.sh user@server:/var/www/scopa-ai
#
# Pages go last. The server answers a file it does not have with the live
# version's page, and a live service worker from before 2026-12-30 keeps such an
# answer for good: a player who got the new page before its scripts were there
# could never start it again. Nothing is deleted, so that open tabs still find their
# files. See docs/deployment.md.
set -eu
cd "$(dirname "$0")/.."
docroot=${1:?usage: sh scripts/upload-3d.sh user@server:/path/to/docroot}
docroot=${docroot%/}
site=${SITE:-https://playscopa.net/3d}

fail() { echo "upload-3d: $1" >&2; exit 1; }
[ -f dist-3d/index.html ] || fail 'dist-3d/ is missing: npm run build:3d'
[ ! -e dist-3d/sw.js ] || fail 'dist-3d/ has a service worker, so it is not the test version'
for page in index.html scopa/index.html briscola/index.html; do
  grep -q 'content="noindex"' "dist-3d/$page" || fail "dist-3d/$page is not a page of the test version"
  for file in $(grep -oE '/3d/assets/[^"]+' "dist-3d/$page"); do
    [ -f "dist-3d${file#/3d}" ] || fail "$file, which $page needs, is missing"
  done
done
for server in wss://playscopa.net/ws wss://playbriscola.com/ws; do
  grep -q "$server" dist-3d/assets/*.js || fail "the build does not know $server"
done

# rsync would create a folder that is not there: ask for a file of the live site first
probe=$(mktemp -d)
trap 'rm -rf "$probe"' EXIT
rsync -a "$docroot/manifest.json" "$probe/" && grep -q '"name": "Scopa AI"' "$probe/manifest.json" ||
  fail "$docroot is not the folder of the live Scopa site (no manifest.json of Scopa AI in it)"

# .claude: an empty folder that a tool leaves in public/, and the build copies
rsync -az --exclude='.claude' --exclude='*.html' dist-3d/ "$docroot/3d/"
rsync -az --exclude='.claude' dist-3d/ "$docroot/3d/"
echo 'Uploaded.'

for page in '' briscola; do
  file="dist-3d/${page:+$page/}index.html"
  curl -fsS "$site/$page" | cmp -s - "$file" || fail "uploaded, but $site/$page does not show $file. Is that the site's docroot?"
done
echo "Online: $site"
