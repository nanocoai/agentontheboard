#!/bin/bash
# A fresh import of the project for CI, with a time limit for each try. Godot's import can hang: on the Mac runners
# one ran on to its job's limit while the same files imported in 16 minutes in another job, and one printed nothing
# for 50 minutes. A try that runs past the limit is stopped (TERM, then KILL 30 s later) and the import is tried once
# more: Godot keeps what the first try imported, so the second does the rest. A try that fails (not a time-out) fails
# at once, and so do two time-outs.
# Each try's whole output goes to <name>-<try>.log in the current folder (the workflows keep these logs), with a line
# a minute ("[ci_import] 12 min"), so the log of a stopped try says what Godot printed last, and when. The last 20 lines
# of each try are printed, and the first line names the machine, to match a slow or a hung import to a kind of runner.
#   GODOT=<godot> client/tools/ci_import.sh <name> [seconds per try, default 1800] [the second try's, if not the same]
# client/tests/test_ci_import.sh checks it with a stand-in for Godot (CI_IMPORT_GRACE_S shortens the 30 s there).
set -u
name=${1:?"usage: ci_import.sh <log name> [seconds per try] [seconds for the second try]"}
limits=("${2:-1800}" "${3:-${2:-1800}}")
grace=${CI_IMPORT_GRACE_S:-30}
: "${GODOT:?set GODOT to the Godot binary}"
client=$(cd "$(dirname "$0")/.." && pwd)

if [ "$(uname)" = Darwin ]; then
  echo "Mac: $(sysctl -n machdep.cpu.brand_string), $(sysctl -n hw.ncpu) CPUs, $(( $(sysctl -n hw.memsize) / 1073741824 )) GB"
else
  echo "CPU: $(sed -n 's/^model name[[:space:]]*: //p' /proc/cpuinfo | head -1), $(nproc) CPUs," \
    "$(( $(sed -n 's/^MemTotal: *\([0-9]*\) kB$/\1/p' /proc/meminfo) / 1048576 )) GB"
fi

for try in 1 2; do
  limit=${limits[try - 1]}
  if [ $((limit % 60)) -eq 0 ]; then within="$((limit / 60)) minutes"; else within="$limit s"; fi
  log="$name-$try.log"
  : > "$log"
  "$GODOT" --headless --path "$client" --import >> "$log" 2>&1 < /dev/null &
  pid=$!
  start=$SECONDS
  minute=0
  stopped=""
  while sleep 1; kill -0 "$pid" 2>/dev/null; do   # asked after the sleep: a try that ended in it did not hang
    t=$((SECONDS - start))
    if [ $((t / 60)) -gt "$minute" ]; then
      minute=$((t / 60))
      echo "[ci_import] $minute min" >> "$log"
    fi
    if [ -z "$stopped" ] && [ "$t" -ge "$limit" ]; then
      stopped=$t
      echo "[ci_import] still importing after $within: stopped" >> "$log"
      kill -TERM "$pid" 2>/dev/null
    elif [ -n "$stopped" ] && [ $((t - stopped)) -ge "$grace" ]; then
      kill -KILL "$pid" 2>/dev/null
    fi
  done
  wait "$pid"
  code=$?
  took="$(( (SECONDS - start) / 60 )) min $(( (SECONDS - start) % 60 )) s"
  grep -v '^\[ci_import\]' "$log" | tail -20
  if [ -z "$stopped" ]; then
    if [ "$code" -ne 0 ]; then
      echo "::error::the import failed (exit $code, after $took; its whole output: $log)"
      exit 1
    fi
    echo "the import took $took (try $try)"
    exit 0
  fi
  echo "::warning::the import was still running after $within (try $try), so it was stopped; its whole output: $log"
done
echo "::error::the import was still running at both tries, the second time after $within"
exit 1
