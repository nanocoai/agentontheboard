#!/bin/bash
# Checks run_android.sh's watchdog and its one more start after a freeze (FREEZE_RETRY=1, as the phone builds workflow
# runs it), the line each freeze gets in CI's job summary, the warm second start (WARM_START), and the times with their
# soft lines (a warning past one, and the job summary's table on every run) with a stand-in for adb and one for the
# app: no device, under a minute. The stand-in app prints what tests/on_device.gd prints, and stops
# printing (a freeze, as in Godot's loading deadlock, decision 98) where a case says. Each case runs a copy of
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
      -c) : > "$dev/log" ;;
      -d) cat "$dev/log" ;;
      *) exec tail -n +1 -f "$dev/log" ;;
    esac ;;
  shell|exec-out)
    line="$*"   # as adb sends it: one line for the device's shell
    case "$line" in
      "pm clear "*) rm -rf "$dev/files" && mkdir -p "$dev/files" ;;
      "pm "*|"input "*|"rm "*|"uiautomator "*) : ;;
      "am force-stop "*)
        [ -f "$dev/app.pid" ] && kill "$(cat "$dev/app.pid")" 2>/dev/null
        rm -f "$dev/app.pid" ;;
      "am start "*)   # (no nohup: no terminal hangs up here, and a Mac's nohup can fail to detach)
        "$here/app.sh" > /dev/null 2>&1 < /dev/null &
        echo $! > "$dev/app.pid" ;;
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
# "<where> <start>", <where> a world or "start" (after its first line), <start> the app's start (1, 2, ...), or "late
# <world> <start>" (after that club's load time, as a freeze in its match would); "fail phone": a failed check;
# "slow <world>": that club's load takes longer than its soft line. It starts from the world
# run_android.sh names in files/on-device-from.txt, as on_device.gd does; "<world> warm" there: that world alone,
# which fails unless the app's data has the first start's note (files/built: a pm clear between them would remove
# it). files/on-device-worlds.txt (WORLDS) names the worlds to check.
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
from=""
warm=""
if [ -f "$dev/files/on-device-from.txt" ]; then
  from=$(cat "$dev/files/on-device-from.txt")
  rm -f "$dev/files/on-device-from.txt"
  echo "$from" >> "$dev/froms"
  set -- $from
  from=${1:-}
  warm=${2:-}
fi
worlds="soccer padel"
[ ! -f "$dev/files/on-device-worlds.txt" ] || worlds=$(cat "$dev/files/on-device-worlds.txt")
say "on-device: renderer mobile on vulkan 1.3.0, SwiftShader Device (Subzero)"
freeze_at start
n=0
if [ -z "$from" ]; then
  say "on-device: keychain: 3 checks, 0 failed"
  if grep -q -x "fail phone" "$dev/case"; then
    err "FAIL phone: a stand-in's check"
    say "on-device: phone: 2 checks, 1 failed"
  else
    say "on-device: phone: 2 checks, 0 failed"
  fi
  n=5
elif [ -n "$warm" ]; then
  say "on-device: a second start of the world $from, with the data of the run before"
else
  say "on-device: once more, from the world $from (the checks before it ran in the try before)"
fi
w_n=0
w_failed=0
for w in soccer padel; do
  if [ "$from" = padel ] && [ "$w" = soccer ]; then continue; fi
  if [ -n "$warm" ] && [ "$w" != "$from" ]; then continue; fi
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
touch "$dev/files/built"
say "on-device: worlds: $w_n checks, $w_failed failed"
say "on-device: errors: 0 shader, 0 script, 0 other"
echo "{\"checks\": $((n + w_n)), \"failed\": $w_failed}" > "$dev/files/on-device.json"
say "on-device: $((n + w_n)) checks, $w_failed failed"
APP
chmod +x "$work/adb" "$work/app.sh"

# run_case <FREEZE_RETRY> <case lines>...: run_android.sh on a new stand-in device; sets out, code, starts, froms,
# threads, summary (CI's job summary)
run_case() {
  local retry=$1
  shift
  stop_app
  case "$work" in */test-run-android.*) rm -rf "$work/device" "$work/client" "$work/summary.md" ;; esac
  mkdir -p "$dev/files" "$work/client/tests"
  : > "$dev/log"
  printf '%s\n' "$@" > "$dev/case"
  cp "$here/run_android.sh" "$work/client/tests/run_android.sh"
  touch "$work/tests.apk"
  run_script "$retry" on-device
}
# run_warm <FREEZE_RETRY> <world> [<case lines>...]: a warm second start of the world on the device the case before
# left (its data kept); the case lines replace that case's
run_warm() {
  local retry=$1 world=$2
  shift 2
  stop_app
  [ $# -eq 0 ] || printf '%s\n' "$@" > "$dev/case"
  : > "$dev/adb.log"
  WARM_START=$world run_script "$retry" on-device-warm
}
run_script() {
  out=$(ADB="$work/adb" APK="$work/tests.apk" FREEZE_RETRY="$1" TEST_QUIET_S=4 TEST_LIMIT_S=60 WORLDS="${WORLDS:-}" \
    TEST_SOFT_S="${TEST_SOFT_S:-}" WANT_RENDERER=mobile GITHUB_STEP_SUMMARY="$work/summary.md" \
    bash "$work/client/tests/run_android.sh" 2>&1 < /dev/null)
  code=$?
  worlds_seen=$(grep -o -E "on-device: world [a-z]+" "$dev/log" 2>/dev/null | awk '{print $3}' | tr '\n' ' ')
  starts=$(cat "$dev/starts" 2>/dev/null || echo 0)
  froms=$(cat "$dev/froms" 2>/dev/null | tr '\n' ' ')
  threads=$(cd "$work/client/build/test-logs/$2" 2>/dev/null && ls threads*.txt 2>/dev/null | tr '\n' ' ')
  summary=$(cat "$work/summary.md" 2>/dev/null)
}

# ok <condition> <what>: the condition is shell code (eval)
ok() {
  checks=$((checks + 1))
  if eval "$1"; then
    [ "${TEST_VERBOSE:-}" = 1 ] && echo "ok: $2"
  else
    failed=$((failed + 1))
    echo "FAIL: $2 (exit $code, $starts starts, from: '$froms', dumps: '$threads')"
    printf '%s\n' "$out" | tail -n 25 | sed 's/^/    /'
  fi
  return 0
}

run_case 1
ok '[ $code -eq 0 ] && [ "$starts" = 1 ]' "no freeze: the run passes, with one start"
ok '! grep -q "::warning" <<< "$out" && [ -z "$threads" ] && ! grep -q "The app froze" <<< "$summary"' \
  "no freeze: no warning, no dump, no freeze in the job summary"
ok 'grep -q "^### On-device times: the worlds: soccer padel school$" <<< "$summary" && grep -q -x "| the soccer club.s first load | 1.0 s | 1200 s | 2400 s |" <<< "$summary" && grep -q -x "| the padel club.s first load | 1.0 s | 1200 s | 2400 s |" <<< "$summary" && grep -q -E "^\| the whole run, to the result \| [0-9]+ s \| - \| 60 s \|$" <<< "$summary"' \
  "the job summary lists every time, with its soft line and its limit: both clubs' loads, and the whole run (no soft line without TEST_SOFT_S)"
ok '! grep -q "Past a soft line" <<< "$summary" && grep -q -x "time: the soccer club.s first load: 1.0 s (soft line: 1200 s, limit: 2400 s)" <<< "$out"' \
  "and the run's own output says each time"

run_case 1 "slow soccer"
ok '[ $code -eq 0 ] && grep -q -x "::warning title=Slower than its soft line::the soccer club.s first load took 1300.0 s, over its soft line of 1200 s (its limit: 2400 s)\. .*" <<< "$out" && [ "$(grep -c "::warning" <<< "$out")" = 1 ]' \
  "a time past its soft line: the run passes, with a GitHub warning that names it (and none for the times under theirs)"
ok 'grep -q -x "| the soccer club.s first load | \*\*1300.0 s: over\*\* | 1200 s | 2400 s |" <<< "$summary" && grep -q "^Past a soft line: 1 " <<< "$summary"' \
  "the job summary marks it, and says how many passed their soft line"

TEST_SOFT_S=0 run_case 1 "fail phone"
ok '[ $code -eq 1 ] && grep -q "::warning title=Slower than its soft line::the whole run, to the result took [0-9]* s, over its soft line of 0 s (its limit: 60 s)" <<< "$out"' \
  "the whole run's soft line comes from TEST_SOFT_S, and a run that fails still lists its times"
ok 'grep -q -E "^\| the whole run, to the result \| \*\*[0-9]+ s: over\*\* \| 0 s \| 60 s \|$" <<< "$summary"' \
  "in the job summary too"
TEST_SOFT_S=1000 run_case 1
ok '[ $code -eq 0 ] && ! grep -q "::warning" <<< "$out" && grep -q -E "^\| the whole run, to the result \| [0-9]+ s \| 1000 s \| 60 s \|$" <<< "$summary"' \
  "a whole run under TEST_SOFT_S: no warning"

run_warm 1 soccer
ok '[ $code -eq 0 ] && [ "$starts" = 2 ] && [ "$froms" = "soccer warm " ]' \
  "then a warm second start of the soccer club (WARM_START): the app starts from it, and passes"
ok '! grep -q -E "^(install|shell pm clear)" "$dev/adb.log"' "the warm start keeps the app's data: no install, no pm clear"
wl="$work/client/build/test-logs/on_device-warm.log"
ok 'grep -q "on-device: world soccer" "$wl" && ! grep -q -E "on-device: (keychain|world padel)" "$wl"' \
  "the warm start runs the soccer club alone (its own log)"
ok '[ -f "$work/client/build/test-logs/on-device/on-device.json" ] && [ -f "$work/client/build/test-logs/on-device-warm/on-device.json" ]' \
  "the first run's result stays; the warm start's goes to on-device-warm"

run_case 1
rm -f "$dev/files/built"   # as after a pm clear: the first start's note is gone
run_warm 1 soccer
ok '[ $code -eq 1 ] && grep -q "FAIL worlds: a second start: the soccer club starts warm" <<< "$out"' \
  "a warm start without the first start's data fails"

run_case 1 "soccer 1"
ok '[ $code -eq 0 ] && [ "$starts" = 2 ] && [ "$froms" = "soccer " ]' \
  "a freeze in the soccer club: one more start, from the soccer club, and the run passes"
ok 'grep -q "^::warning title=The app froze::The app froze in the soccer club (.*godotengine/godot#125817" <<< "$out"' \
  "a GitHub warning names the soccer club and the deadlock"
ok '[ "$threads" = "threads.txt " ]' "the first freeze's threads are kept"
ok 'grep -q "^### The app froze" <<< "$summary" && [ "$(grep -c "^- " <<< "$summary")" = 1 ] && grep -q -E "^- The app froze in the soccer club at [0-9:]{8} UTC, [0-9]+ s after its start\. Its threads: client/build/test-logs/on-device/threads\.txt\. The app started once more, from there\.$" <<< "$summary"' \
  "the job summary has a line for the freeze: where, when, its threads' file, and the second start"
ok '[ "$(grep -c "on-device: keychain:" "$dev/log")" = 1 ] && grep -q "^two tries: the first froze in the soccer club" <<< "$out"' \
  "the second start leaves out the checks the first ran, and the run says it took two"

ok '! grep -q "(first try)" <<< "$summary$out"' "a freeze before any time: no time is the first try's"

run_case 1 "padel 1"
ok '[ $code -eq 0 ] && [ "$froms" = "padel " ]' "a freeze in the padel club: once more, from the padel club"
ok 'grep -q -x "| the soccer club.s first load (first try) | 1.0 s | 1200 s | 2400 s |" <<< "$summary" && grep -q -x "| the padel club.s first load | 1.0 s | 1200 s | 2400 s |" <<< "$summary" && grep -q -x "time: the soccer club.s first load (first try): 1.0 s (soft line: 1200 s, limit: 2400 s)" <<< "$out"' \
  "the soccer club's load, measured before the freeze, is marked as the first try's; the padel club's is the second's"
ok '[ "$(awk "/once more/ {m = 1} m && /on-device: world/ {print \$NF; exit}" "$dev/log")" = padel ]' \
  "the second start leaves out the soccer club"

run_case 1 "late soccer 1"
ok '[ $code -eq 0 ] && [ "$starts" = 2 ] && [ "$(grep -c "^| the soccer club.s first load" <<< "$summary")" = 2 ] && grep -q -x "| the soccer club.s first load (first try) | 1.0 s | 1200 s | 2400 s |" <<< "$summary" && grep -q -x "| the soccer club.s first load | 1.0 s | 1200 s | 2400 s |" <<< "$summary"' \
  "a freeze after the soccer club's load: the job summary has its load twice, the first try's marked"
ok '[ "$(grep -c "(first try)" <<< "$summary")" = 1 ] && grep -q -E "^\| the whole run, to the result \| [0-9]+ s \|" <<< "$summary"' \
  "only that line: the padel club's load and the whole run are the second try's"

run_case 1 "soccer 1" "soccer 2"
ok '[ $code -eq 1 ] && [ "$starts" = 2 ]' "a second freeze fails the run"
ok '[ "$threads" = "threads-2.txt threads.txt " ] && grep -q -E "^FAIL the app.s log has had no new line for [0-9]+ s.*in the soccer club" <<< "$out"' \
  "with both freezes' threads, and the world it froze in"
ok '[ "$(grep -c "^- The app froze in the soccer club" <<< "$summary")" = 2 ] && grep -q "Its threads: client/build/test-logs/on-device/threads-2\.txt\. The run fails\.$" <<< "$summary" && [ "$(grep -c "^### The app froze" <<< "$summary")" = 1 ]' \
  "the job summary has a line for each freeze, under one heading"

run_case "" "soccer 1"
ok '[ $code -eq 1 ] && [ "$starts" = 1 ] && ! grep -q "::warning" <<< "$out"' \
  "without FREEZE_RETRY (a run on a computer), a freeze fails the run at once"
ok '[ "$threads" = "threads.txt " ]' "with the app's threads"

run_case 1 "start 1"
ok '[ $code -eq 1 ] && [ "$starts" = 1 ]' "a freeze before the worlds fails the run: no world to start from"
ok 'grep -q "^- The app froze before the worlds at .*The run fails\.$" <<< "$summary"' "and the job summary says so"

run_case 1
run_warm 1 soccer "soccer 2"
ok '[ $code -eq 1 ] && [ "$starts" = 2 ] && [ "$froms" = "soccer warm " ]' \
  "a freeze in the warm start fails it at once, FREEZE_RETRY or not: a warm start compiles no shaders, so it never starts again"
ok '! grep -q "::warning" <<< "$out" && grep -q -E "^FAIL the app.s log has had no new line for [0-9]+ s, .*, in the soccer club \(a warm second start\)$" <<< "$out" && grep -q "^- The app froze in the soccer club (a warm second start) at .*The run fails\.$" <<< "$summary"' \
  "its failure and its summary line say it was the warm start"
ok '[ "$threads" = "threads.txt " ] && [ -f "$work/client/build/test-logs/on-device-warm/threads.txt" ]' \
  "its threads go with the warm start's files"

run_case 1 "fail phone" "soccer 1"
ok '[ $code -eq 1 ] && [ "$starts" = 2 ] && grep -q "^FAIL a check failed in the first try" <<< "$out"' \
  "a check that failed before the freeze fails the run, though the second start passes"

run_case 1 "script soccer 1" "soccer 1"
ok '[ $code -eq 1 ] && [ "$starts" = 2 ] && grep -q "^FAIL shader or script errors in the log" <<< "$out"' \
  "a script error in a first try that froze fails the run, though the second start passes"
run_case 1 "soccer 1" "script soccer 2"
ok '[ $code -eq 1 ] && [ "$starts" = 2 ] && grep -q "^FAIL shader or script errors in the log" <<< "$out"' \
  "a script error in the second start fails the run"
run_case 1
run_warm 1 soccer "script soccer 2"
ok '[ $code -eq 1 ] && [ "$starts" = 2 ] && grep -q "^FAIL shader or script errors in the log" <<< "$out"' \
  "a script error in the warm start fails it"

WORLDS=padel run_case 1
ok '[ $code -eq 0 ] && [ "$starts" = 1 ] && [ "$worlds_seen" = "padel " ] && [ "$(cat "$dev/files/on-device-worlds.txt")" = padel ]' \
  "WORLDS=padel: the app checks the padel club alone (worlds: '$worlds_seen')"
WORLDS=padel run_warm 1 padel
ok '[ $code -eq 0 ] && [ "$starts" = 2 ] && [ "$froms" = "padel warm " ]' "then its warm second start passes"
ok 'grep -q "^### On-device times: the padel club (a warm second start)$" <<< "$summary" && grep -q -x "| the padel club.s load, warm | 1.0 s | 1000 s | 2400 s |" <<< "$summary"' \
  "the warm start's times have a table of their own, after the first start's"
WORLDS="soccer" run_case 1 "soccer 1"
ok '[ $code -eq 0 ] && [ "$starts" = 2 ] && [ "$froms" = "soccer " ] && [ "$worlds_seen" = "soccer soccer " ]' \
  "WORLDS=soccer: after a freeze, the second start checks the soccer club alone too (worlds: '$worlds_seen')"
WORLDS="tennis" run_case 1
ok '[ $code -eq 2 ] && [ "$starts" = 0 ] && grep -q "^FAIL WORLDS is soccer, padel, school or some of them, not tennis" <<< "$out"' \
  "WORLDS names only soccer, padel and school"

echo "test_run_android: $checks checks, $([ $failed -eq 0 ] && echo ok || echo "$failed failed")"
[ $failed -eq 0 ]
