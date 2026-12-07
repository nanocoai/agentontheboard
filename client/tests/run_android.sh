#!/bin/bash
# Runs the on-device checks (tests/on_device.tscn) on the Android emulator or phone adb sees: exports the
# "Android tests" preset (the app with its tests folder, package dev.agentontheboard.client.tests, so it never replaces
# the app itself), installs it, starts it and waits for its result in logcat. Godot's Android export settings (the
# SDK, a debug keystore) must be set, as for the app (client/README.md).
#   GODOT=/path/to/Godot [ADB=/path/to/adb] [ANDROID_SERIAL=emulator-5554] client/tests/run_android.sh
# The log goes to client/build/test-logs/on_device.log. Exit status 0 when every check passed.
set -u
cd "$(dirname "$0")/.." || exit 2
: "${GODOT:?set GODOT to the Godot binary}"
ADB=${ADB:-adb}
PKG=dev.agentontheboard.client.tests
APK=build/android/agent-office-tests.apk
LIMIT=${TEST_LIMIT_S:-180}
mkdir -p build/android build/test-logs
log=build/test-logs/on_device.log
if ! "$GODOT" --headless --path . --export-debug "Android tests" "$APK" > build/test-logs/android-export.log 2>&1 \
    || [ ! -f "$APK" ]; then
  echo "FAIL the Android test build did not export (build/test-logs/android-export.log)"
  exit 1
fi
# Godot's Android export stops the adb server when it ends (export/android/shutdown_adb_on_exit): wait until adb
# sees the device again
start=$SECONDS
until [ "$("$ADB" get-state 2>/dev/null)" = "device" ]; do
  if [ $((SECONDS - start)) -ge 60 ]; then
    echo "FAIL adb sees no device"
    exit 1
  fi
  sleep 1
done
"$ADB" install -r "$APK" > /dev/null || { echo "FAIL adb install"; exit 1; }
"$ADB" shell am force-stop "$PKG"
"$ADB" logcat -c
"$ADB" shell am start -n "$PKG/com.godot.game.GodotAppLauncher" > /dev/null || { echo "FAIL adb start"; exit 1; }
start=$SECONDS
while :; do
  "$ADB" logcat -d -s godot:V > "$log" 2>/dev/null
  grep -q -E "on-device: [0-9]+ checks, [0-9]+ failed" "$log" && break
  if [ $((SECONDS - start)) -ge "$LIMIT" ]; then
    echo "FAIL no result in $LIMIT s"
    tail -n 20 "$log"
    exit 1
  fi
  sleep 1
done
grep -E "on-device:|FAIL|SCRIPT ERROR|Parse Error|keychain:" "$log" | sed -E 's/^.* godot +: //'
echo "on the device: $("$ADB" shell run-as "$PKG" cat files/on-device.json 2>/dev/null)"
grep -q -E "on-device: [0-9]+ checks, 0 failed" "$log"
