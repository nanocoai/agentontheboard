#!/bin/bash
# Builds the app's Android plugin (Kotlin, in plugin/: Health Connect, the photo picker and the camera, Custom Tabs,
# and the links that open the app), runs its unit tests, and puts the AAR where the Android export finds it:
# client/addons/agent_office_android/bin/agent-office-android.aar. That folder is not in git: run this before an
# Android export (the phone builds workflow does). The export plugin next to it adds the AAR, its Maven
# dependencies and the app's link filters to the app's Gradle build (Godot 4.7's v2 plugins; the Android presets
# use the Gradle build).
#   client/native/android/build.sh [--no-tests] [--write-locks]
# Every library, its own dependencies and the build's tools are locked to the versions in the lockfiles
# (plugin/gradle.lockfile, buildscript-gradle.lockfile): --write-locks writes them again after a version changes.
# Needs JDK 17 and the Android SDK with platform 36 and build-tools 36.1.0 (what Godot 4.7.2's build template uses):
# JAVA_HOME and ANDROID_HOME, or else Godot's editor settings (export/android/java_sdk_path, android_sdk_path).
# Gradle 8.11.1 (the build template's version) is downloaded once and checked by its SHA-256, into
# ${GRADLE_USER_HOME:-~/.gradle}/agent-office/.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
client=$(cd "$here/../.." && pwd)
tests=1
write_locks=0
for a in "$@"; do
  case "$a" in
    --no-tests) tests=0 ;;
    --write-locks) write_locks=1 ;;
    *) echo "FAIL unknown option: $a"; exit 1 ;;
  esac
done

GRADLE_VERSION=8.11.1
GRADLE_SHA256=f397b287023acdba1e9f6fc5ea72d22dd63669d59ed4a289a29b1a76eee151c6
home=${GRADLE_USER_HOME:-$HOME/.gradle}
dist="$home/agent-office/gradle-$GRADLE_VERSION"
if [ ! -x "$dist/bin/gradle" ]; then
  mkdir -p "$home/agent-office"
  zip="$home/agent-office/gradle-$GRADLE_VERSION-bin.zip"
  curl -fsSL --retry 3 -o "$zip.part" "https://services.gradle.org/distributions/gradle-$GRADLE_VERSION-bin.zip"
  if ! echo "$GRADLE_SHA256  $zip.part" | shasum -a 256 -c - > /dev/null; then
    rm -f "$zip.part"
    echo "FAIL the Gradle download does not match its checksum"
    exit 1
  fi
  rm -rf "$dist"
  unzip -q -o "$zip.part" -d "$home/agent-office"
  rm -f "$zip.part"
fi

# the JDK and the SDK: the environment, else what Godot's editor uses
settings=""
for f in "$HOME/Library/Application Support/Godot/editor_settings-4.7.tres" "$HOME/.config/godot/editor_settings-4.7.tres"; do
  [ -f "$f" ] && settings="$f" && break
done
setting() { [ -n "$settings" ] && sed -n "s|^export/android/$1 = \"\(.*\)\"$|\1|p" "$settings" | head -1; }
export JAVA_HOME=${JAVA_HOME:-$(setting java_sdk_path)}
export ANDROID_HOME=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$(setting android_sdk_path)}}
[ -n "$JAVA_HOME" ] && [ -d "$JAVA_HOME" ] || { echo "FAIL set JAVA_HOME to a JDK 17"; exit 1; }
[ -n "$ANDROID_HOME" ] && [ -d "$ANDROID_HOME" ] || { echo "FAIL set ANDROID_HOME to the Android SDK"; exit 1; }

# the AAR carries no dependencies: the export plugin names them for the app. The two lists must agree.
deps() { grep -E "^\s*implementation\(\"" "$here/plugin/build.gradle.kts" | sed -E 's/.*implementation\("([^"]+)"\).*/\1/' | sort; }
named() { sed -n '/^const DEPENDENCIES/,/^]/p' "$client/addons/agent_office_android/export_plugin.gd" \
  | grep -oE '"[^"]+:[^"]+:[^"]+"' | tr -d '"' | sort; }
if [ "$(deps)" != "$(named)" ]; then
  echo "FAIL plugin/build.gradle.kts and export_plugin.gd name different dependencies:"
  diff <(deps) <(named) || true
  exit 1
fi

tasks=(:plugin:assembleRelease)
[ $tests -eq 1 ] && tasks+=(:plugin:testReleaseUnitTest)
if [ $write_locks -eq 1 ]; then
  # everything the build resolves: the tools, each configuration, and what the build and the tests use
  "$dist/bin/gradle" -p "$here" --no-daemon --console=plain -q --write-locks \
    buildEnvironment :plugin:dependencies :plugin:assembleRelease :plugin:testReleaseUnitTest > /dev/null
  echo "lockfiles written: $here/buildscript-gradle.lockfile, $here/plugin/gradle.lockfile"
fi
"$dist/bin/gradle" -p "$here" --no-daemon --console=plain -q "${tasks[@]}"
out="$client/addons/agent_office_android/bin"
mkdir -p "$out"
cp "$here/plugin/build/outputs/aar/plugin-release.aar" "$out/agent-office-android.aar"
if [ $tests -eq 1 ]; then
  results=$(find "$here/plugin/build/test-results" -name "TEST-*.xml" 2>/dev/null)
  n=$(cat $results 2>/dev/null | grep -o '<testcase ' | wc -l | tr -d ' ')
  echo "unit tests: $n passed"
fi
echo "ok $(du -k "$out/agent-office-android.aar" | cut -f1) KB: $out/agent-office-android.aar"
