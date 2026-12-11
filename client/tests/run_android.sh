#!/bin/bash
# Runs the on-device checks (tests/on_device.tscn) on the Android emulator or phone adb sees: exports the
# "Android tests" preset (the app with its tests folder, package dev.agentontheboard.client.tests, so it never replaces
# the app itself), installs it, starts it and waits for its result in logcat. Godot's Android export settings (the
# SDK, a debug keystore) must be set, as for the app (client/README.md).
#   GODOT=/path/to/Godot [ADB=/path/to/adb] [ANDROID_SERIAL=emulator-5554] [HEALTH=granted] [WANT_RENDERER=mobile]
#     client/tests/run_android.sh
# APK=/path/to/agent-office-tests.apk installs a tests build made before instead (then GODOT is not needed).
# The tests build runs the Mobile renderer on Vulkan, as the app does on a phone (the preset's command line), and the
# sport worlds' checks (tests/world_checks.gd) open the soccer club and its match in it. WANT_RENDERER=mobile fails
# the run when the device drew with another renderer (Godot falls back to OpenGL where Vulkan does not start).
# Health Connect: the test app starts with no permission, and the checks open Health Connect's own permission screen
# as the app's consent screen does; this script taps "Allow all" and Allow on it with UI Automator (through adb: it
# works on an emulator with no window), and the checks then read the last 7 days. HEALTH=granted allows the test app
# beforehand instead (adb), as a person who allowed it in Health Connect itself: then no screen opens.
# The log goes to client/build/test-logs/on_device.log, and the result and the pictures to
# client/build/test-logs/on-device/: on-device.json, each view's picture as the app saw it (<view>.png) and the
# device's own screenshot taken while the app held that view (<view>-screen.png). The frame rates are printed for
# information only. Exit status 0 when every check passed and the log has no shader or script error; 3 when adb did
# not reach the device, or could not install or start the app (the phone builds workflow tries those once more on a
# new emulator). A run that fails also keeps the device's whole log (logcat-all.txt there); one whose app stops before
# its result fails at once, and so does one whose log has no new line for 10 minutes (TEST_QUIET_S: a frozen app),
# after a dump of the app's threads (threads.txt there).
# FREEZE_RETRY=1 (the phone builds workflow sets it): an app that froze in a world (Godot's loading deadlock,
# godotengine/godot#125817, decision 98) gets one more start instead. The script keeps its threads (threads.txt),
# prints a GitHub warning that names the world, stops the app and starts it again from that world, with its data (the
# shaders the first try compiled stay in its cache; tests/on_device.gd leaves out the checks the first try ran, and
# their lines stay in the log). A second freeze fails the run (its threads: threads-2.txt), and so does a check that
# failed in the first try. A warm start (WARM_START) never gets one more start: it compiles no shaders, so a freeze
# there would mean its loads spread over the worker pool are not safe (decision 98), and it fails at once. In CI
# ($GITHUB_STEP_SUMMARY) each freeze also gets a line in the job's summary: where, when, and its threads' file.
# tests/test_run_android.sh checks this with a stand-in for adb.
# WARM_START=soccer or padel: a second start of that world alone, after a run of this script on the same device: no
# export, no install and no pm clear, so the app keeps that run's data (its shader cache, and the note that the world's
# pipelines were built, decision 98). The world must start warm: no warm-up, its loads spread over the worker pool, as
# on most starts on a phone (tests/world_checks.gd: its load and first view). Its log and pictures go to
# client/build/test-logs/on_device-warm.log and on-device-warm/.
# WORLDS=soccer, padel or school (all three by default): the worlds to check (CI checks each world on its own
# emulator). The app reads them from files/on-device-worlds.txt and keeps it, so a second start after a freeze checks
# the same worlds. A warm start checks its own world only.
# Times: at its end (also when it fails, once the app started) the script lists the times the checks measured (a
# club's load, the soccer match's warm-up: tests/world_checks.gd's "worlds: time" lines, with their soft lines,
# world_checks.gd's SOFT_S) and the whole run's (from the install to the result; its soft line: TEST_SOFT_S, none
# without it), each with its soft line and its limit. A time past its soft line still passes (the limits stay as they
# are), but gets a GitHub warning, and in CI ($GITHUB_STEP_SUMMARY) the job summary has a table of every time on every
# run, so a run twice as slow shows while the checks stay green (decision 98). After a freeze, the times of the first
# try say so ("(first try)"): the second start measures the world it froze in again.
set -u
case "${WARM_START:-}" in
  ""|soccer|padel) ;;
  *) echo "FAIL WARM_START is soccer or padel, not $WARM_START"; exit 2 ;;
esac
set -f   # the names as words, never as file names
# shellcheck disable=SC2086 # one space between the names
WORLDS=$(echo ${WORLDS:-})
for w in $WORLDS; do
  case "$w" in
    soccer|padel|school) ;;
    *) echo "FAIL WORLDS is soccer, padel, school or some of them, not $WORLDS"; exit 2 ;;
  esac
done
set +f
given=${APK:+$(cd "$(dirname "$APK")" && pwd)/$(basename "$APK")}
cd "$(dirname "$0")/.." || exit 2
ADB=${ADB:-adb}
PKG=dev.agentontheboard.client.tests
APK=${given:-build/android/agent-office-tests.apk}
LIMIT=${TEST_LIMIT_S:-900}
QUIET=${TEST_QUIET_S:-600}
OUT=build/test-logs/on-device${WARM_START:+-warm}
mkdir -p build/android build/test-logs
rm -rf "$OUT" && mkdir -p "$OUT"
log=build/test-logs/on_device${WARM_START:+-warm}.log
if [ -z "$given" ] && [ -z "${WARM_START:-}" ]; then
  : "${GODOT:?set GODOT to the Godot binary, or APK to a tests build}"
  # the app's Android plugin (Health Connect, photos, Custom Tabs, links): the Gradle build adds it
  if [ ! -f addons/agent_office_android/bin/agent-office-android.aar ] && ! native/android/build.sh --no-tests; then
    echo "FAIL the app's Android plugin did not build (native/android/build.sh)"
    exit 1
  fi
  if ! "$GODOT" --headless --path . --install-android-build-template --export-debug "Android tests" "$APK" \
      > build/test-logs/android-export.log 2>&1 \
      || [ ! -f "$APK" ]; then
    echo "FAIL the Android test build did not export (build/test-logs/android-export.log)"
    exit 1
  fi
fi
run_t0=$SECONDS   # the whole run's time: from here (the install) to the result (times_report)
# A Godot editor that quits stops the adb server when an Android preset is runnable and its editor setting
# export/android/shutdown_adb_on_exit is on (the default). No preset here is runnable now; wait until adb sees the
# device all the same (another tool may have stopped it)
start=$SECONDS
until [ "$("$ADB" get-state 2>/dev/null)" = "device" ]; do
  if [ $((SECONDS - start)) -ge 60 ]; then
    echo "FAIL adb sees no device"
    exit 3
  fi
  sleep 1
done
if [ -n "${WARM_START:-}" ]; then
  # a second start: the app as the run before left it
  "$ADB" shell pm path "$PKG" > /dev/null 2>&1 || { echo "FAIL WARM_START: the tests build is not installed"; exit 1; }
else
  "$ADB" install -r "$APK" > /dev/null || { echo "FAIL adb install"; exit 3; }
  # a first start, as after a fresh install: no data and no shader cache from an earlier run (CI's emulator is new)
  "$ADB" shell pm clear "$PKG" > /dev/null
  # Health Connect: the test app may read nothing (the default), or, with HEALTH=granted, it was allowed beforehand
  for p in READ_EXERCISE READ_DISTANCE READ_HEART_RATE READ_ACTIVITY_INTENSITY; do
    if [ "${HEALTH:-}" = granted ]; then
      "$ADB" shell pm grant "$PKG" "android.permission.health.$p" 2> /dev/null
    else
      "$ADB" shell pm revoke "$PKG" "android.permission.health.$p" 2> /dev/null
    fi
  done
fi

# Health Connect's permission screen, through UI Automator: the screen's elements as text (adb), then a tap on the
# one whose text is the given one. On Android 14 and later the screen belongs to Health Connect's controller.
screen=""
read_screen() {
  screen=""
  "$ADB" shell uiautomator dump /sdcard/agent-office-window.xml > /dev/null 2>&1 || return 1
  screen=$("$ADB" exec-out cat /sdcard/agent-office-window.xml 2>/dev/null | tr '>' '\n' | grep '<node')
  grep -q 'package="com[.a-z]*healthconnect' <<< "$screen"
}
tap_text() {
  local node
  node=$(grep -F "text=\"$1\"" <<< "$screen" | grep 'enabled="true"' | head -1)
  [ -n "$node" ] || return 1
  set -- $(sed -E 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/' <<< "$node")
  "$ADB" shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2))
}
# scroll_down: the screen's content up by half a screen (Health Connect keeps Allow off until its page was read to the
# end, when the page is taller than the screen: a small screen, or one turned on its side)
scroll_down() {
  set -- $(head -1 <<< "$screen" | sed -n -E 's/.*bounds="\[0,0\]\[([0-9]+),([0-9]+)\]".*/\1 \2/p')
  [ $# -eq 2 ] || return 1
  "$ADB" shell input swipe $(($1 / 2)) $(($2 * 3 / 4)) $(($1 / 2)) $(($2 / 4)) 300
}
# allow_health: one step on the screen, when it is up: Health Connect's first-run page, then "Allow all", then Allow
# (after a scroll to the page's end while it is off). Answers 0 once Allow was tapped.
all_on=0
allow_health() {
  read_screen || return 1
  if tap_text "Get started"; then return 1; fi
  if [ $all_on -eq 0 ] && tap_text "Allow all"; then all_on=1; return 1; fi
  if grep -F 'text="Allow"' <<< "$screen" | grep -q 'enabled="false"'; then scroll_down; return 1; fi
  tap_text "Allow"
}

# device_log: on a failure, the device's whole log (every app's, not only Godot's) to $OUT/logcat-all.txt, and its
# errors from the system and the test app
device_log() {
  "$ADB" logcat -d > "$OUT/logcat-all.txt" 2>/dev/null
  grep -E " [EF] (AndroidRuntime|ActivityManager|ActivityTaskManager|libc|DEBUG|godot|vulkan|gfxstream)|ANR in" \
    "$OUT/logcat-all.txt" | tail -30
  echo "the device's whole log: client/$OUT/logcat-all.txt"
}
# dump_threads: every thread's stack in the app, to $OUT/threads.txt (a second dump: threads-2.txt; debuggerd needs
# root: the emulator's Google APIs image has su), and for each thread that runs Godot's code, its first three frames
# outside the C library
dumped=""   # the file dump_threads wrote ("" when the app had no process)
dump_threads() {
  local pid f="$OUT/threads.txt"
  dumped=""
  [ -e "$f" ] && f="$OUT/threads-2.txt"
  pid=$("$ADB" shell pidof "$PKG" 2>/dev/null | tr -d '\r')
  [ -n "$pid" ] || { echo "the app has no process: no threads to dump"; return; }
  { "$ADB" shell su 0 debuggerd -b "$pid" || "$ADB" shell debuggerd -b "$pid"; } > "$f" 2>&1
  awk '/^"/ {name = $0; n = 0}
    / #[0-9]+ pc / && !/bionic|libc\+\+/ && n < 3 {
      sub(/^ +/, ""); sub(/ \(BuildId.*/, ""); sub(/\/data\/app\/.*\/lib\/[a-z0-9_]+\//, ""); top[name] = top[name] "\n    " $0; n++
    }
    /libgodot/ {godot[name] = 1}
    END {for (t in godot) print t top[t]}' "$f" | head -60
  echo "the app's threads: client/$f"
  dumped="client/$f"
}
# world_name: a world of tests/world_checks.gd ("on-device: world <name>" in the log), in words
world_name() {
  local w="the world $1"
  case "$1" in
    soccer) w="the soccer club" ;;
    padel) w="the padel club" ;;
    school) w="the classroom" ;;
  esac
  echo "$w${WARM_START:+ (a warm second start)}"
}
# freeze_note: a line in CI's job summary ($GITHUB_STEP_SUMMARY, when it is set) for a freeze: where, when (the
# runner's clock, and the time since the app's start), its threads' file, and what came next ($1)
freeze_note() {
  [ -n "${GITHUB_STEP_SUMMARY:-}" ] || return 0
  grep -q '^### The app froze' "$GITHUB_STEP_SUMMARY" 2>/dev/null || printf '%s\n\n%s\n\n' "### The app froze" \
    "Godot's loading deadlock (godotengine/godot#125817, decision 98): the app's log had no new line for $QUIET s." \
    >> "$GITHUB_STEP_SUMMARY"
  local place="before the worlds"
  [ -z "${where:-}" ] || place="in $where"
  echo "- The app froze $place at $(date -u +%H:%M:%S) UTC, $((SECONDS - start)) s after its start. Its threads: ${dumped:-none (the app had no process)}. $1" \
    >> "$GITHUB_STEP_SUMMARY"
}
# start_from: tells the app where to start (tests/on_device.gd reads files/on-device-from.txt as it starts): a world,
# and "warm" after it for a warm second start. Answers 0 when the app's file says so.
start_from() {
  "$ADB" shell "run-as $PKG sh -c 'mkdir -p files && echo $1 > files/on-device-from.txt'"
  [ "$("$ADB" shell "run-as $PKG cat files/on-device-from.txt" 2>/dev/null | tr -d '\r')" = "$1" ]
}
# tell_worlds: the worlds this run checks (WORLDS), in the app's files (tests/on_device.gd reads
# files/on-device-worlds.txt and keeps it). Answers 0 when the app's file says so.
tell_worlds() {
  "$ADB" shell "run-as $PKG sh -c 'mkdir -p files && echo $WORLDS > files/on-device-worlds.txt'"
  [ "$("$ADB" shell "run-as $PKG cat files/on-device-worlds.txt" 2>/dev/null | tr -d '\r')" = "$WORLDS" ]
}

# times_report: the times (see the top), once the app has started: a line for each, a GitHub warning for each one past
# its soft line, and in CI a table of them all in the job summary. The log's lines up to retry_line are the first
# try's, when a freeze started the app once more.
app_started=""
retry_line=0
times_report() {
  [ -n "$app_started" ] || return 0
  local n key took soft limit what rows="" over=0 cell
  while IFS='|' read -r n key took soft limit what; do
    [ -n "$key" ] || continue
    [ "$n" -gt 0 ] && [ "$n" -le "$retry_line" ] && what="$what (first try)"
    cell="$took s"
    if [ "$soft" != "-" ] && awk -v a="$took" -v b="$soft" 'BEGIN { exit !(a > b) }'; then
      over=$((over + 1))
      cell="**$took s: over**"
      echo "::warning title=Slower than its soft line::$what took $took s, over its soft line of $soft s (its limit: $limit s). The checks still pass, but this is more than about 1.3 times the slowest time of round 4's CI runs (decision 98)."
    fi
    [ "$soft" = "-" ] || soft="$soft s"
    echo "time: $what: $took s (soft line: $soft, limit: $limit s)"
    rows="$rows| $what | $cell | $soft | $limit s |"$'\n'
  done < <({ grep -n -o -E "worlds: time [a-z_]+ [0-9.]+ s, soft line [0-9-]+ s, limit [0-9]+ s: .*" "$log" 2>/dev/null \
      | tr -d '\r' \
      | sed -E 's/^([0-9]+):worlds: time ([a-z_]+) ([0-9.]+) s, soft line ([0-9-]+) s, limit ([0-9]+) s: (.*)$/\1|\2|\3|\4|\5|\6/'
    echo "0|run|$((SECONDS - run_t0))|${TEST_SOFT_S:--}|$LIMIT|the whole run, to the result"; })
  [ -n "${GITHUB_STEP_SUMMARY:-}" ] || return 0
  local title
  if [ -n "${WARM_START:-}" ]; then
    title=$(world_name "$WARM_START")
  else
    case "$WORLDS" in
      soccer|padel|school) title=$(world_name "$WORLDS") ;;
      "soccer padel") title="the soccer and padel clubs" ;;
      *) title="the worlds: ${WORLDS:-soccer padel school}" ;;
    esac
  fi
  {
    printf '### On-device times: %s\n\n' "$title"
    [ $over -eq 0 ] || printf '%s\n\n' "Past a soft line: $over (the checks still pass; a soft line is about 1.3 times the slowest time of round 4's CI runs)."
    printf '| | Took | Soft line | Limit |\n|---|---:|---:|---:|\n%s\n' "$rows"
  } >> "$GITHUB_STEP_SUMMARY"
}

"$ADB" shell am force-stop "$PKG"
"$ADB" logcat -c
# the app's log as it comes (a long run outlasts what logcat -d still holds)
"$ADB" logcat -s godot:V > "$log" 2>/dev/null &
logcat=$!
trap 'kill $logcat 2>/dev/null; times_report' EXIT
if [ -n "${WARM_START:-}" ] && ! start_from "$WARM_START warm"; then
  echo "FAIL adb could not tell the app to start $(world_name "$WARM_START")"
  exit 3
fi
if [ -n "$WORLDS" ] && [ -z "${WARM_START:-}" ] && ! tell_worlds; then
  echo "FAIL adb could not tell the app its worlds ($WORLDS)"
  exit 3
fi
"$ADB" shell am start -n "$PKG/com.godot.game.GodotAppLauncher" > /dev/null || { echo "FAIL adb start"; exit 3; }
start=$SECONDS
app_started=1
# gone: adb answers, and the app has no process
gone() {
  [ "$("$ADB" shell echo up 2>/dev/null | tr -d '\r')" = up ] && ! "$ADB" shell pidof "$PKG" > /dev/null 2>&1
}
gone_n=0
heard=$SECONDS   # when the app's log last grew
heard_size=0
asked=""     # when the checks asked Health Connect (seconds), "" before
allowed=0
taken=" "    # the views whose screenshot was taken
tries=1      # the app's starts (FREEZE_RETRY: 2 after a freeze)
froze_in=""  # the world the first try froze in
while :; do
  grep -q -E "on-device: [0-9]+ checks, [0-9]+ failed" "$log" && break
  if ! kill -0 $logcat 2>/dev/null; then   # adb's server went away (and came back): read on from the last line
    since=$(grep -o -E '^[0-9]{2}-[0-9]{2} [0-9:.]{12}' "$log" | tail -1)   # (that line comes twice)
    "$ADB" logcat ${since:+-T "$since"} -s godot:V >> "$log" 2>/dev/null &
    logcat=$!
  fi
  if [ $allowed -eq 0 ] && grep -q "phone: asking Health Connect" "$log" && ! grep -q "phone: Health Connect answered" "$log"; then
    [ -n "$asked" ] || asked=$SECONDS
    if allow_health; then
      allowed=1
      echo "Health Connect's permission screen: tapped Allow all and Allow"
    elif [ $((SECONDS - asked)) -ge 60 ]; then
      allowed=1
      echo "FAIL Health Connect's permission screen did not show Allow in 60 s; what was on the screen:"
      grep -o -E '(text|resource-id|package)="[^"]+"' <<< "$screen" | head -40
      "$ADB" shell input keyevent KEYCODE_BACK   # the checks get Health Connect's answer and say what failed
    fi
  fi
  # a world's view held on the screen (tests/world_checks.gd holds each for a few seconds): the device's screenshot
  for v in $(grep -o -E "on-device: view [a-z_]+" "$log" | awk '{print $3}'); do
    case "$taken" in *" $v "*) continue ;; esac
    "$ADB" exec-out screencap -p > "$OUT/$v-screen.png" 2>/dev/null || rm -f "$OUT/$v-screen.png"
    taken="$taken$v "
  done
  # the app stopped before its result (a crash, or Android closed it): fail now, not at the time limit. Only when adb
  # answers, three times in a row (on a computer, another program's adb kill-server stops adb for a moment)
  if [ $((SECONDS - start)) -ge 20 ] && gone; then
    gone_n=$((gone_n + 1))
  else
    gone_n=0
  fi
  if [ $gone_n -ge 3 ]; then
    sleep 2   # its last lines
    grep -q -E "on-device: [0-9]+ checks, [0-9]+ failed" "$log" && break
    echo "FAIL the app stopped after $((SECONDS - start)) s, before its result"
    tail -n 20 "$log"
    device_log
    exit 1
  fi
  # a frozen app (its main thread waits forever, as in Godot's loading deadlock, decision 98) writes nothing more: fail
  # after QUIET seconds of silence, with its threads, rather than at the time limit. With FREEZE_RETRY=1, a first
  # freeze in a world starts the app once more, from that world; never a warm start's
  size=$(wc -c < "$log")
  if [ "$size" -ne "$heard_size" ]; then
    heard_size=$size
    heard=$SECONDS
  elif [ $((SECONDS - heard)) -ge "$QUIET" ]; then
    world=$(grep -o -E "on-device: world [a-z]+" "$log" | tail -1 | awk '{print $3}')
    where=${world:+$(world_name "$world")}
    if [ "${FREEZE_RETRY:-}" = 1 ] && [ $tries -eq 1 ] && [ -n "$world" ] && [ -z "${WARM_START:-}" ]; then
      echo "the app froze in $where: its log has had no new line for $QUIET s, $((SECONDS - start)) s after its start"
      tail -n 20 "$log"
      dump_threads
      echo "::warning title=The app froze::The app froze in $where (Godot's loading deadlock, godotengine/godot#125817, decision 98): no log line for $QUIET s. Its threads are in threads.txt. Once more, from $where."
      freeze_note "The app started once more, from there."
      retry_line=$(( $(wc -l < "$log") ))   # the times in the log so far are the first try's (times_report)
      "$ADB" shell am force-stop "$PKG"
      if ! start_from "$world"; then
        echo "FAIL adb could not tell the app to start from $where"
        exit 3
      fi
      "$ADB" shell am start -n "$PKG/com.godot.game.GodotAppLauncher" > /dev/null || { echo "FAIL adb start"; exit 3; }
      tries=2
      froze_in=$world
      start=$SECONDS
      heard=$SECONDS
      gone_n=0
      sleep 1
      continue
    fi
    echo "FAIL the app's log has had no new line for $QUIET s, $((SECONDS - start)) s after its start${where:+, in $where}"
    tail -n 20 "$log"
    dump_threads
    freeze_note "The run fails."
    device_log
    exit 1
  fi
  if [ $((SECONDS - start)) -ge "$LIMIT" ]; then
    echo "FAIL no result in $LIMIT s"
    tail -n 20 "$log"
    dump_threads
    device_log
    exit 1
  fi
  sleep 1
done
sleep 1
{ kill $logcat && wait $logcat; } 2>/dev/null   # (wait: no "Terminated" line from bash)
grep -E "on-device:|FAIL|SCRIPT ERROR|SHADER ERROR|Parse Error|keychain:|phone:|worlds:" "$log" | grep -v "on-device: view " \
  | sed -E 's/^.* godot +: //' | awk '!seen[$0]++'
"$ADB" shell run-as "$PKG" cat files/on-device.json > "$OUT/on-device.json" 2>/dev/null
echo "on the device: $(cat "$OUT/on-device.json")"
# the pictures the app kept of each view (user://worlds)
for v in $(grep -o -E "on-device: view [a-z_]+" "$log" | awk '!seen[$3]++ {print $3}'); do
  "$ADB" exec-out run-as "$PKG" cat "files/worlds/$v.png" > "$OUT/$v.png" 2>/dev/null
  [ -s "$OUT/$v.png" ] || rm -f "$OUT/$v.png"
done
echo "pictures in client/$OUT: $(ls "$OUT" | grep -c '\.png$')"
"$ADB" shell rm -f /sdcard/agent-office-window.xml
[ $tries -eq 1 ] || echo "two tries: the first froze in $(world_name "$froze_in"), the second started from it"
status=0
grep -q -E "on-device: [0-9]+ checks, 0 failed" "$log" || status=1
# a check that failed in a first try that froze (the second try's count leaves it out)
if [ $status -eq 0 ] && grep -q -E " godot +: FAIL " "$log"; then
  echo "FAIL a check failed in the first try:"
  grep -E " godot +: FAIL " "$log" | sed -E 's/^.* godot +: //' | head -10
  status=1
fi
# an error the app's own error log could not see (before its first scene, or in the engine's own messages); as
# tests/run.sh, a script error fails the run even when the checks say 0 failed (it stops a check part way). The log
# holds both tries of a retry, and a warm start has its own: every run is checked
if grep -E "SCRIPT ERROR|SHADER ERROR|Parse Error|Failed to load script|shader compilation failed|Error compiling" "$log" \
    | sed -E 's/^.* godot +: //' | head -20 | grep .; then
  echo "FAIL shader or script errors in the log"
  status=1
fi
if [ -n "${WANT_RENDERER:-}" ] && ! grep -q -E "on-device: renderer ${WANT_RENDERER} " "$log"; then
  echo "FAIL the device did not draw with the ${WANT_RENDERER} renderer"
  status=1
fi
[ $status -eq 0 ] || device_log
exit $status
