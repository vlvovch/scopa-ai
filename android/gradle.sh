#!/bin/sh
# Gradle with the Java that Capacitor needs (21), whatever `java` is on the
# PATH: JAVA_HOME if it is new enough, else an installed JDK 21, else the one
# inside Android Studio. Usage: sh android/gradle.sh <tasks>
set -eu
cd "$(dirname "$0")"

new_enough() {
  [ -x "$1/bin/java" ] && v=$("$1/bin/java" -version 2>&1 | sed -n '1s/^[^"]*"\([0-9]*\).*/\1/p') && [ "${v:-0}" -ge 21 ]
}
for home in "${JAVA_HOME:-}" "$(/usr/libexec/java_home -F -v 21 2>/dev/null || true)" "/Applications/Android Studio.app/Contents/jbr/Contents/Home"; do
  if [ -n "$home" ] && new_enough "$home"; then
    export JAVA_HOME="$home"
    exec ./gradlew "$@"
  fi
done
echo "gradle.sh: no JDK 21 found (set JAVA_HOME, or install Temurin 21 or Android Studio)" >&2
exit 1
