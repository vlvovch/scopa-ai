#!/bin/sh
# Google Play build of the Android app, from the command line:
#   web bundle (npm run android:sync) → signed release bundle →
#   android/app/build/outputs/bundle/release/app-release.aab, which is
#   uploaded by hand in the Play Console. --no-sync skips the web bundle when
#   android/app/src/main/assets/public is already current.
#
# Needs android/keystore.properties (git-ignored), which says where the upload
# key of the app on Google Play is. No password in there: the script asks for
# it (or takes SCOPA_KEYSTORE_PASSWORD, and SCOPA_KEY_PASSWORD when the key has
# one of its own) and hands it to Gradle in the environment only.
#
#   storeFile=/path/to/android.keystore
#   keyAlias=android
#
# Raise versionCode in android/app/build.gradle before every upload. See
# docs/android.md.
set -eu
cd "$(dirname "$0")/.."

SYNC=1
for arg in "$@"; do
  case "$arg" in
    --no-sync) SYNC=0 ;;
    *) echo "usage: sh android/release.sh [--no-sync]" >&2; exit 2 ;;
  esac
done

PROPS=android/keystore.properties
if [ ! -f "$PROPS" ]; then
  echo "release.sh: $PROPS is missing (storeFile=…, keyAlias=…; see the top of this script)" >&2
  exit 1
fi
SCOPA_KEYSTORE=$(sed -n 's/^storeFile *= *//p' "$PROPS")
SCOPA_KEY_ALIAS=$(sed -n 's/^keyAlias *= *//p' "$PROPS")
if [ ! -f "$SCOPA_KEYSTORE" ] || [ -z "$SCOPA_KEY_ALIAS" ]; then
  echo "release.sh: no keystore at \"$SCOPA_KEYSTORE\", or no keyAlias in $PROPS" >&2
  exit 1
fi

if [ -z "${SCOPA_KEYSTORE_PASSWORD:-}" ]; then
  [ -t 0 ] || { echo "release.sh: run it in a terminal, it asks for the keystore password" >&2; exit 1; }
  trap 'stty echo' EXIT INT TERM
  stty -echo
  printf 'Keystore password: '; read -r SCOPA_KEYSTORE_PASSWORD; echo
  printf 'Key password (Return if it is the same): '; read -r SCOPA_KEY_PASSWORD; echo
  stty echo
  trap - EXIT INT TERM
fi
[ -n "${SCOPA_KEY_PASSWORD:-}" ] || SCOPA_KEY_PASSWORD=$SCOPA_KEYSTORE_PASSWORD
export SCOPA_KEYSTORE SCOPA_KEY_ALIAS SCOPA_KEYSTORE_PASSWORD SCOPA_KEY_PASSWORD

if [ "$SYNC" = 1 ]; then
  npm run android:sync
fi

# No daemon: one that stays would keep the passwords in its memory
sh android/gradle.sh --no-daemon bundleRelease

AAB=android/app/build/outputs/bundle/release/app-release.aab
unzip -l "$AAB" | grep -q 'META-INF/.*\.\(RSA\|EC\|DSA\)$' || { echo "release.sh: $AAB is not signed" >&2; exit 1; }
echo "release.sh: $AAB ($(sed -n 's/^ *versionName "\(.*\)"/\1/p' android/app/build.gradle), code $(sed -n 's/^ *versionCode //p' android/app/build.gradle))"
