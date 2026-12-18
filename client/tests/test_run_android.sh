#!/bin/bash
# Checks run_android.sh's watchdog (a frozen app fails the run, at its first freeze), the line a freeze gets in CI's job
# summary, the warm second start (WARM_START), the times with their soft lines (a warning past one, and the job summary's
# table on every run), Android's Back (also with Android's box "<app> isn't responding" in front), and the app's end (a
# crash as it quits fails the run, an app that does not end gets a warning), with a stand-in for
# adb and one for the app: no device, about a minute. The
# stand-in app prints what tests/on_device.gd prints, and stops printing (a freeze, as in Godot's loading deadlock,
# decision 98) where a case says. Each case runs a copy of
# run_android.sh in a folder of its own, on a new stand-in device (a warm start: on the device of the case before).
#   client/tests/test_run_android.sh            (TEST_VERBOSE=1 prints every check)
set -u
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d "${TMPDIR:-/tmp}/test-run-android.XXXXXX") || exit 2
dev=$work/device
checks=0
failed=0
out=""
code=0

stop_app() {
  [ -f "$dev/app.pid" ] && kill "$(cat "$dev/app.pid")" 2>/dev/null
  rm -f "$dev/app.pid"
}
cleanup() {
  stop_app
  case "$work" in */test-run-android.*) rm -rf "$work" ;; esac
}
trap cleanup EXIT

# The stand-in for adb: one device (device/: the app's log, its data in files/, its process), one app (app.sh).
cat > "$work/adb" <<'ADB'
#!/bin/bash
here=$(cd "$(dirname "$0")" && pwd)
dev=$here/device
cmd=$1
shift
echo "$cmd $*" >> "$dev/adb.log"
case "$cmd" in
  get-state) echo device ;;
  install) echo Success ;;
  logcat)
    case "${1:-}" in
      -c) : > "$dev/log" && rm -f "$dev/crash" ;;   # (its default buffers hold the crash log too)
      -d) cat "$dev/log" ;;
      -b) [ "$*" = "-b crash -d" ] && cat "$dev/crash" 2> /dev/null ;;   # the crash log
      *) exec tail -n +1 -f "$dev/log" ;;
    esac ;;
  shell|exec-out)
    line="$*"   # as adb sends it: one line for the device's shell
    case "$line" in
      "pm clear "*) rm -rf "$dev/files" && mkdir -p "$dev/files" ;;
      "input keyevent KEYCODE_BACK")   # to what is in front: Android's box takes it (and stays), else the app
        if [ -f "$dev/box" ]; then echo back >> "$dev/box-backs"; else echo back >> "$dev/backs"; fi ;;
      "input tap "*)   # a tap on the box's Wait closes it
        set -- $line
        if [ -f "$dev/box" ] && [ "$3" -ge 46 ] && [ "$3" -le 673 ] && [ "$4" -ge 890 ] && [ "$4" -le 974 ]; then
          rm -f "$dev/box"
        fi ;;
      "cat /sdcard/agent-office-window.xml")   # UI Automator's dump: the app, with Android's box when it is up
        printf '<?xml version="1.0" encoding="UTF-8"?><hierarchy rotation="0">'
        if [ -f "$dev/box" ]; then
          printf '<node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="android" '
          printf 'enabled="true" bounds="[46,705][673,988]">'
          printf '<node index="0" text="Agent Office tests isn&apos;t responding" resource-id="android:id/alertTitle" '
          printf 'class="android.widget.TextView" package="android" enabled="true" bounds="[88,735][631,790]" />'
          printf '<node index="1" text="Close app" resource-id="android:id/aerr_close" class="android.widget.Button" '
          printf 'package="android" clickable="true" enabled="true" bounds="[46,806][673,890]" />'
          printf '<node index="2" text="Wait" resource-id="android:id/aerr_wait" class="android.widget.Button" '
          printf 'package="android" clickable="true" enabled="true" bounds="[46,890][673,974]" /></node>'
        else
          printf '<node index="0" text="" resource-id="" class="android.view.SurfaceView" '
          printf 'package="dev.agentontheboard.client.tests" enabled="true" bounds="[0,0][720,1600]" />'
        fi
        printf '</hierarchy>' ;;
      "pm "*|"input "*|"rm "*|"uiautomator "*) : ;;
      "am force-stop "*)
        [ -f "$dev/app.pid" ] && kill "$(cat "$dev/app.pid")" 2>/dev/null
        rm -f "$dev/app.pid" ;;
      "am start "*)   # an app that runs comes to the front; else it starts
        if ! { [ -f "$dev/app.pid" ] && kill -0 "$(cat "$dev/app.pid")" 2>/dev/null; }; then
          "$here/app.sh" > /dev/null 2>&1 < /dev/null &   # (no nohup: no terminal hangs up here, and a Mac's can fail)
          echo $! > "$dev/app.pid"
        fi ;;
      "pidof "*) [ -f "$dev/app.pid" ] && kill -0 "$(cat "$dev/app.pid")" 2>/dev/null && cat "$dev/app.pid" ;;
      "echo "*) echo "${line#echo }" ;;
      "su 0 debuggerd -b "*|"debuggerd -b "*)
        printf '"rd.client.tests" sysTid=%s\n    #00 pc 0000000003f48fd4  /data/app/x/lib/x86_64/libgodot_android.so\n\n' \
          "${line##* }" ;;
      "screencap "*) echo "a picture" ;;
      "run-as "*) cd "$dev" && eval "${line#run-as * }" ;;   # in the app's own folder, as the app
      *) echo "the stand-in adb does not know: $line" >&2; exit 1 ;;
    esac ;;
  *) echo "the stand-in adb does not know: $cmd $*" >&2; exit 1 ;;
esac
ADB

# The stand-in app: what tests/on_device.gd prints, to the device's log. device/case says where it freezes: a line
# "<where> <start>", <where> a world or "start" (after its first line), <start> the app's start (1, or 2 for a warm
# one), or "late <world> <start>" (after that club's load time, as a freeze in its match would); "fail phone": a failed
# check; "slow <world>": that club's load takes longer than its soft line; "back": it asks for Android's Back as the
# office's checks do, and goes on once it came back from the background; "back ends": the second Back ends it; with
# "back", "anr": Android's box "<app> isn't responding" comes up right before the app asks for its first Back (the box,
# then its log line), "anr late": the box comes 2 s after its line, "anr none": no box comes (an app in the background).
# files/on-device-warm.txt (WARM_START) names the world of a warm start, as on_device.gd reads it: that world alone, which
# fails unless the app's data has the first start's note (files/built: a pm clear between them would remove it).
# files/on-device-worlds.txt (WORLDS) names the worlds to check.
cat > "$work/app.sh" <<'APP'
#!/bin/bash
dev=$(cd "$(dirname "$0")" && pwd)/device
start=$(( $(cat "$dev/starts" 2>/dev/null || echo 0) + 1 ))
echo "$start" > "$dev/starts"
say() { echo "12-09 10:00:00.000  4914  4944 I godot   : $*" >> "$dev/log"; }
err() { echo "12-09 10:00:00.000  4914  4944 E godot   : $*" >> "$dev/log"; }
freeze_at() { if grep -q -x "$1 $start" "$dev/case"; then exec sleep 600; fi; }
freeze_late_at() { if grep -q -x "late $1 $start" "$dev/case"; then exec sleep 600; fi; }
script_error_at() {   # a script error stops a check part way: the counts can still say 0 failed
  if grep -q -x "script $1 $start" "$dev/case"; then
    err "SCRIPT ERROR: Invalid access to property or key 'plan' on a base object of type 'Nil'."
    err "          at: _soccer (res://tests/world_checks.gd:120)"
  fi
}
warm=""
if [ -f "$dev/files/on-device-warm.txt" ]; then
  warm=$(cat "$dev/files/on-device-warm.txt")
  rm -f "$dev/files/on-device-warm.txt"
fi
worlds="soccer padel"
[ ! -f "$dev/files/on-device-worlds.txt" ] || worlds=$(cat "$dev/files/on-device-worlds.txt")
say "on-device: renderer mobile on vulkan 1.3.0, SwiftShader Device (Subzero)"
freeze_at start
n=0
n_failed=0
if [ -z "$warm" ]; then
  say "on-device: keychain: 3 checks, 0 failed"
  if grep -q -x "fail phone" "$dev/case"; then
    err "FAIL phone: a stand-in's check"
    say "on-device: phone: 2 checks, 1 failed"
    n_failed=1
  else
    say "on-device: phone: 2 checks, 0 failed"
  fi
  n=5
else
  say "on-device: a second start of the world $warm, with the data of the run before"
fi
w_n=0
w_failed=0
for w in soccer padel; do
  if [ -n "$warm" ] && [ "$w" != "$warm" ]; then continue; fi
  if [ -z "$warm" ]; then case " $worlds " in *" $w "*) ;; *) continue ;; esac; fi
  say "on-device: world $w"
  script_error_at "$w"
  freeze_at "$w"
  say "on-device: view ${w}_overview"
  say "worlds: the $w club is in after 1.0 s"
  took=1.0
  if grep -q -x "slow $w" "$dev/case"; then took=1300.0; fi
  if [ -n "$warm" ]; then
    say "worlds: time ${w}_warm_load $took s, soft line 1000 s, limit 2400 s: the $w club's load, warm"
  else
    say "worlds: time ${w}_load $took s, soft line 1200 s, limit 2400 s: the $w club's first load"
  fi
  freeze_late_at "$w"
  w_n=$((w_n + 2))
  if [ -n "$warm" ] && [ ! -f "$dev/files/built" ]; then
    err "FAIL worlds: a second start: the $w club starts warm"
    w_failed=$((w_failed + 1))
  fi
done
# n_of <call>: how often adb was called with it. Back, then Back again, then a start from the launcher
n_of() { grep -c -- "$1" "$dev/adb.log"; }
# until_back <n>: until the app got its nth Back (one that the box took is not the app's), 8 s at most (the checks'
# BACK_S); it says that it waits, as the checks do (each second here)
until_back() {
  local i=0
  until [ "$(grep -c . "$dev/backs" 2>/dev/null)" -ge "$1" ]; do
    [ $i -lt 40 ] || return 1
    sleep 0.2
    i=$((i + 1))
    [ $((i % 5)) -ne 0 ] || say "on-device: still waiting for Back, $((i / 5)) s"
  done
}
if grep -q "^back" "$dev/case"; then
  if grep -q "^anr" "$dev/case"; then
    if grep -q -x "anr" "$dev/case"; then touch "$dev/box"; fi
    if grep -q -x "anr late" "$dev/case"; then { sleep 2; touch "$dev/box"; } & fi
    echo "12-09 10:00:00.000   597  4701 E ActivityManager: ANR in dev.agentontheboard.client.tests" \
      "(dev.agentontheboard.client.tests/com.godot.game.GodotAppLauncher)" >> "$dev/log"
    # the app asks for Back once the script read the screen for the box (its two logs are two readers here, and one
    # can be a moment behind the other), or after 2 s (a script that does not look for the box)
    i=0
    until grep -q "^exec-out cat /sdcard/agent-office-window.xml" "$dev/adb.log" || [ $i -ge 10 ]; do
      sleep 0.2
      i=$((i + 1))
    done
  fi
  say "on-device: press Back (the menu is open)"
  if ! until_back 1; then
    err "FAIL worlds: Back closes the menu, and the app stays in front (false, 0 times away)"
    w_failed=$((w_failed + 1))
  else
    say "on-device: press Back (nothing is open)"
    if ! until_back 2; then
      err "FAIL worlds: Back puts the app in the background, and it comes back (0 times away)"
      w_failed=$((w_failed + 1))
    else
      say "on-device: in the background"
      if grep -q -x "back ends" "$dev/case"; then exit 0; fi
      until [ "$(n_of "am start .*LAUNCHER")" -ge 1 ]; do sleep 0.2; done
    fi
  fi
fi
touch "$dev/files/built"
say "on-device: worlds: $w_n checks, $w_failed failed"
say "on-device: errors: 0 shader, 0 script, 0 other"
echo "{\"checks\": $((n + w_n)), \"failed\": $((n_failed + w_failed))}" > "$dev/files/on-device.json"
say "on-device: $((n + w_n)) checks, $((n_failed + w_failed)) failed"
# its end: "crash end" aborts as it quits, as Godot 4.7.2 did (the system's lines in the device's crash log); "other
# crash": another app crashes meanwhile; "hang end": Godot's own end waits for ever
crash() {   # crash <pid> <name>: a crash's lines, as Android writes them
  local c="12-09 10:00:01.000"
  echo "$c  $1  4944 F libc    : FORTIFY: pthread_mutex_lock called on a destroyed mutex (0x73c8afd647f0)"
  echo "$c  $1  4944 F libc    : Fatal signal 6 (SIGABRT), code -1 (SI_QUEUE) in tid 4944 (VkThread), pid $1 (${2: -15})"
  echo "$c  5001  5001 F DEBUG   : pid: $1, tid: 4944, name: VkThread  >>> $2 <<<"
  echo "$c  5001  5001 F DEBUG   : Abort message: 'FORTIFY: pthread_mutex_lock called on a destroyed mutex (0x73c8afd647f0)'"
  echo "$c  5001  5001 F DEBUG   :       #00 pc 000000000005cb90  /apex/com.android.runtime/lib64/bionic/libc.so (abort+192) (BuildId: eb58b4d4)"
  echo "$c  5001  5001 F DEBUG   :       #05 pc 0000000001604b1f  /data/app/~~C5Q==/$2-RyG==/lib/x86_64/libgodot_android.so (BuildId: f0c51381)"
  echo "$c  5001  5001 F DEBUG   :       #13 pc 0000000001220849  /data/app/~~C5Q==/$2-RyG==/lib/x86_64/libgodot_android.so (Java_org_godotengine_godot_GodotLib_step+793) (BuildId: f0c51381)"
}
if grep -q -x "other crash" "$dev/case"; then crash 3100 com.google.android.apps.messaging >> "$dev/crash"; fi
if grep -q -x "crash end" "$dev/case"; then crash 4914 dev.agentontheboard.client.tests >> "$dev/crash"; fi
if grep -q -x "hang end" "$dev/case"; then exec sleep 600; fi
APP
chmod +x "$work/adb" "$work/app.sh"

# run_case <case lines>...: run_android.sh on a new stand-in device; sets out, code, starts, threads, summary (CI's job
# summary)
run_case() {
  stop_app
  case "$work" in */test-run-android.*) rm -rf "$work/device" "$work/client" "$work/summary.md" ;; esac
  mkdir -p "$dev/files" "$work/client/tests"
  : > "$dev/log"
  printf '%s\n' "$@" > "$dev/case"
  cp "$here/run_android.sh" "$work/client/tests/run_android.sh"
  touch "$work/tests.apk"
  run_script on-device
}
# run_warm <world> [<case lines>...]: a warm second start of the world on the device the case before left (its data
# kept); the case lines replace that case's
run_warm() {
  local world=$1
  shift
  stop_app
  [ $# -eq 0 ] || printf '%s\n' "$@" > "$dev/case"
  : > "$dev/adb.log"
  WARM_START=$world run_script on-device-warm
}
run_script() {
  out=$(ADB="$work/adb" APK="$work/tests.apk" TEST_QUIET_S=4 TEST_LIMIT_S=60 WORLDS="${WORLDS:-}" \
    TEST_SOFT_S="${TEST_SOFT_S:-}" TEST_ANR_S="${TEST_ANR_S:-}" TEST_END_S="${TEST_END_S:-}" \
    WANT_RENDERER=mobile GITHUB_STEP_SUMMARY="$work/summary.md" \
    bash "$work/client/tests/run_android.sh" 2>&1 < /dev/null)
  code=$?
  worlds_seen=$(grep -o -E "on-device: world [a-z]+" "$dev/log" 2>/dev/null | awk '{print $3}' | tr '\n' ' ')
  starts=$(cat "$dev/starts" 2>/dev/null || echo 0)
  threads=$(cd "$work/client/build/test-logs/$1" 2>/dev/null && ls threads*.txt 2>/dev/null | tr '\n' ' ')
  summary=$(cat "$work/summary.md" 2>/dev/null)
}

# ok <condition> <what>: the condition is shell code (eval)
ok() {
  checks=$((checks + 1))
  if eval "$1"; then
    [ "${TEST_VERBOSE:-}" = 1 ] && echo "ok: $2"
  else
    failed=$((failed + 1))
    echo "FAIL: $2 (exit $code, $starts starts, worlds: '$worlds_seen', dumps: '$threads')"
    printf '%s\n' "$out" | tail -n 25 | sed 's/^/    /'
  fi
  return 0
}

run_case
ok '[ $code -eq 0 ] && [ "$starts" = 1 ]' "no freeze: the run passes, with one start"
ok '! grep -q "::warning" <<< "$out" && [ -z "$threads" ] && ! grep -q "The app froze" <<< "$summary"' \
  "no freeze: no warning, no dump, no freeze in the job summary"
ok 'grep -q "^### On-device times: the worlds: soccer padel school office$" <<< "$summary" && grep -q -x "| the soccer club.s first load | 1.0 s | 1200 s | 2400 s |" <<< "$summary" && grep -q -x "| the padel club.s first load | 1.0 s | 1200 s | 2400 s |" <<< "$summary" && grep -q -E "^\| the whole run, to the result \| [0-9]+ s \| - \| 60 s \|$" <<< "$summary"' \
  "the job summary lists every time, with its soft line and its limit: both clubs' loads, and the whole run (no soft line without TEST_SOFT_S)"
ok '! grep -q "Past a soft line" <<< "$summary" && grep -q -x "time: the soccer club.s first load: 1.0 s (soft line: 1200 s, limit: 2400 s)" <<< "$out"' \
  "and the run's own output says each time"
ok 'grep -q -E "^the app ended [0-9]+ s after its result, without a crash$" <<< "$out" && [ ! -e "$work/client/build/test-logs/on-device/crash.txt" ]' \
  "the app's end: it ended without a crash, and no crash log is kept"

run_case "slow soccer"
ok '[ $code -eq 0 ] && grep -q -x "::warning title=Slower than its soft line::the soccer club.s first load took 1300.0 s, over its soft line of 1200 s (its limit: 2400 s)\. .*" <<< "$out" && [ "$(grep -c "::warning" <<< "$out")" = 1 ]' \
  "a time past its soft line: the run passes, with a GitHub warning that names it (and none for the times under theirs)"
ok 'grep -q -x "| the soccer club.s first load | \*\*1300.0 s: over\*\* | 1200 s | 2400 s |" <<< "$summary" && grep -q "^Past a soft line: 1 " <<< "$summary"' \
  "the job summary marks it, and says how many passed their soft line"

TEST_SOFT_S=0 run_case "fail phone"
ok '[ $code -eq 1 ] && grep -q "::warning title=Slower than its soft line::the whole run, to the result took [0-9]* s, over its soft line of 0 s (its limit: 60 s)" <<< "$out"' \
  "the whole run's soft line comes from TEST_SOFT_S, and a run that fails still lists its times"
ok 'grep -q -E "^\| the whole run, to the result \| \*\*[0-9]+ s: over\*\* \| 0 s \| 60 s \|$" <<< "$summary"' \
  "in the job summary too"
TEST_SOFT_S=1000 run_case
ok '[ $code -eq 0 ] && ! grep -q "::warning" <<< "$out" && grep -q -E "^\| the whole run, to the result \| [0-9]+ s \| 1000 s \| 60 s \|$" <<< "$summary"' \
  "a whole run under TEST_SOFT_S: no warning"

run_warm soccer
ok '[ $code -eq 0 ] && [ "$starts" = 2 ] && [ "$worlds_seen" = "soccer " ]' \
  "then a warm second start of the soccer club (WARM_START): it passes"
ok '! grep -q -E "^(install|shell pm clear)" "$dev/adb.log"' "the warm start keeps the app's data: no install, no pm clear"
wl="$work/client/build/test-logs/on_device-warm.log"
ok 'grep -q "on-device: world soccer" "$wl" && ! grep -q -E "on-device: (keychain|world padel)" "$wl"' \
  "the warm start runs the soccer club alone (its own log)"
ok '[ -f "$work/client/build/test-logs/on-device/on-device.json" ] && [ -f "$work/client/build/test-logs/on-device-warm/on-device.json" ]' \
  "the first run's result stays; the warm start's goes to on-device-warm"

run_case
rm -f "$dev/files/built"   # as after a pm clear: the first start's note is gone
run_warm soccer
ok '[ $code -eq 1 ] && grep -q "FAIL worlds: a second start: the soccer club starts warm" <<< "$out"' \
  "a warm start without the first start's data fails"

run_case "soccer 1"
ok '[ $code -eq 1 ] && [ "$starts" = 1 ] && grep -q -E "^FAIL the app.s log has had no new line for [0-9]+ s, .*, in the soccer club$" <<< "$out"' \
  "a freeze in the soccer club fails the run at once, and says where: no second start"
ok '[ "$threads" = "threads.txt " ]' "with the app's threads"
ok '[ "$(grep -c "^### The app froze" <<< "$summary")" = 1 ] && grep -q "godotengine/godot#125817" <<< "$summary" && grep -q -E "^- The app froze in the soccer club at [0-9:]{8} UTC, [0-9]+ s after its start\. Its threads: client/build/test-logs/on-device/threads\.txt\.$" <<< "$summary"' \
  "the job summary says so: where, when, and its threads' file"

run_case "late soccer 1"
ok '[ $code -eq 1 ] && grep -q -x "| the soccer club.s first load | 1.0 s | 1200 s | 2400 s |" <<< "$summary" && grep -q -E "^\| the whole run, to the result \| [0-9]+ s \|" <<< "$summary"' \
  "a freeze after the soccer club's load: the job summary still has the times measured before it"

run_case "start 1"
ok '[ $code -eq 1 ] && [ "$starts" = 1 ]' "a freeze before the worlds fails the run"
ok 'grep -q "^- The app froze before the worlds at " <<< "$summary"' "and the job summary says so"

run_case
run_warm soccer "soccer 2"
ok '[ $code -eq 1 ] && [ "$starts" = 2 ]' "a freeze in the warm start fails it at once too"
ok 'grep -q -E "^FAIL the app.s log has had no new line for [0-9]+ s, .*, in the soccer club \(a warm second start\)$" <<< "$out" && grep -q "^- The app froze in the soccer club (a warm second start) at " <<< "$summary"' \
  "its failure and its summary line say it was the warm start"
ok '[ "$threads" = "threads.txt " ] && [ -f "$work/client/build/test-logs/on-device-warm/threads.txt" ]' \
  "its threads go with the warm start's files"

run_case "script soccer 1"
ok '[ $code -eq 1 ] && grep -q "^FAIL shader or script errors in the log" <<< "$out"' \
  "a script error fails the run, though its checks say 0 failed"
run_case
run_warm soccer "script soccer 2"
ok '[ $code -eq 1 ] && [ "$starts" = 2 ] && grep -q "^FAIL shader or script errors in the log" <<< "$out"' \
  "a script error in the warm start fails it"

WORLDS=padel run_case
ok '[ $code -eq 0 ] && [ "$starts" = 1 ] && [ "$worlds_seen" = "padel " ] && [ "$(cat "$dev/files/on-device-worlds.txt")" = padel ]' \
  "WORLDS=padel: the app checks the padel club alone (worlds: '$worlds_seen')"
WORLDS=padel run_warm padel
ok '[ $code -eq 0 ] && [ "$starts" = 2 ] && [ "$worlds_seen" = "padel " ]' "then its warm second start passes"
ok 'grep -q "^### On-device times: the padel club (a warm second start)$" <<< "$summary" && grep -q -x "| the padel club.s load, warm | 1.0 s | 1000 s | 2400 s |" <<< "$summary"' \
  "the warm start's times have a table of their own, after the first start's"
run_case back
ok '[ $code -eq 0 ] && [ "$starts" = 1 ] && [ "$(grep -c "input keyevent KEYCODE_BACK" "$dev/adb.log")" = 2 ]' \
  "Android's Back: pressed once for each line that asks for it, and the app that went to the background is the one that comes back"
ok '[ "$(grep -c "^shell am start .*android.intent.category.LAUNCHER" "$dev/adb.log")" = 1 ] && grep -q "^Android.s Back put the app in the background" <<< "$out"' \
  "from the launcher, once"
run_case "back ends"
ok '[ $code -eq 1 ] && [ "$starts" = 1 ] && grep -q "^FAIL Android.s Back ended the app" <<< "$out"' \
  "a Back that ends the app fails the run, and the app does not start again"
ok 'grep -q "^logcat -s ActivityManager:E" "$dev/adb.log"' "the script reads ActivityManager's errors, for Android's box"

run_case back anr
ok '[ $code -eq 0 ] && [ ! -f "$dev/box" ] && [ ! -s "$dev/box-backs" ] && [ "$(grep -c . "$dev/backs")" = 2 ]' \
  "Android's box \"isn't responding\" as the app asks for Back: the run passes, the box is gone, and both Backs went to the app"
ok '[ "$(grep -c "^shell input tap 359 932$" "$dev/adb.log")" = 1 ] && grep -q "^Android.s box \"isn.t responding\" is in front: tapped Wait$" <<< "$out" && grep -q "^Android says that an app is not responding: dev.agentontheboard.client.tests " <<< "$out"' \
  "one tap, on its Wait, and the run's output says so"
ok '[ "$(grep -c "ANR in " "$work/client/build/test-logs/on-device/anr.log")" -ge 1 ]' "its line is in on-device/anr.log"
run_case back "anr late"
ok '[ $code -eq 0 ] && [ ! -f "$dev/box" ] && [ ! -s "$dev/box-backs" ] && [ "$(grep -c . "$dev/backs")" = 2 ]' \
  "a box that comes a moment after its line: Back waits for it, and goes to the app"
TEST_ANR_S=1 run_case back "anr none"
ok '[ $code -eq 0 ] && [ "$(grep -c . "$dev/backs")" = 2 ] && ! grep -q "^shell input tap" "$dev/adb.log"' \
  "an ANR with no box (TEST_ANR_S): Back goes after that time, and nothing is tapped"

run_case "crash end"
crash_log=$work/client/build/test-logs/on-device/crash.txt
ok '[ $code -eq 1 ] && grep -q -x "FAIL the app crashed as it quit, after its result, in its thread VkThread: Abort message: .FORTIFY: pthread_mutex_lock called on a destroyed mutex (0x73c8afd647f0)." <<< "$out"' \
  "a crash as the app quits, after a result that passed: the run fails, and says how and in which thread"
ok 'grep -q -x "    #05 pc 0000000001604b1f  libgodot_android.so" <<< "$out" && grep -q -x "    #13 pc 0000000001220849  libgodot_android.so (Java_org_godotengine_godot_GodotLib_step+793)" <<< "$out" && ! grep -q "#00 pc" <<< "$out"' \
  "with its frames outside the C library, in short"
ok 'grep -q "^its crash log: client/build/test-logs/on-device/crash.txt$" <<< "$out" && grep -q -F ">>> dev.agentontheboard.client.tests <<<" "$crash_log"' \
  "and its crash log is kept"
ok 'grep -q "^### The app crashed as it quit$" <<< "$summary" && grep -q -x -- "- After its result, in the padel club, in its thread VkThread: Abort message: .FORTIFY: pthread_mutex_lock called on a destroyed mutex (0x73c8afd647f0).\. Its crash log: client/build/test-logs/on-device/crash.txt\." <<< "$summary"' \
  "the job summary says so"
run_warm soccer "none"
ok '[ $code -eq 0 ] && grep -q -E "^the app ended [0-9]+ s after its result, without a crash$" <<< "$out"' \
  "the next start's end is its own: the crash before it is not counted again"
run_case "other crash"
ok '[ $code -eq 0 ] && grep -q -E "^the app ended [0-9]+ s after its result, without a crash$" <<< "$out" && [ ! -e "$crash_log" ]' \
  "another app's crash is not the app's"
TEST_END_S=2 run_case "hang end"
ok '[ $code -eq 0 ] && grep -q "^::warning title=The app did not end::the app still runs 2 s after its result" <<< "$out" && [ "$threads" = "threads.txt " ]' \
  "an app that does not end after its result (TEST_END_S): a warning and its threads, and the run passes"

WORLDS="tennis" run_case
ok '[ $code -eq 2 ] && [ "$starts" = 0 ] && grep -q "^FAIL WORLDS is soccer, padel, school, office or some of them, not tennis" <<< "$out"' \
  "WORLDS names only soccer, padel, school and office"

echo "test_run_android: $checks checks, $([ $failed -eq 0 ] && echo ok || echo "$failed failed")"
[ $failed -eq 0 ]
