#!/bin/bash
# Runs the client's Godot tests one by one, each alone and with a time limit, prints a line per test and fails when
# any test fails. A test is tests/test_<name>.gd: a scene (tests/test_<name>.tscn, for tests that use the app's
# autoloads) or a --script run. Import the project first (Godot --headless --path client --import).
#   GODOT=/path/to/Godot client/tests/run.sh               every test
#   GODOT=/path/to/Godot client/tests/run.sh test_emoji    some tests
# A name may start with a folder under tests/ (the runner's own stand-in tests: tests/runner/check.sh). Each test's
# output goes to client/build/test-logs/<name>.log.
# Each test runs with a home folder of its own, a new empty one that goes when the test ends (HOME, and APPDATA and
# XDG_DATA_HOME where a system takes those): so its user:// files are there, never the app's on this computer. A test
# reads no recent offices, sign-in or settings of the app, and leaves none behind: the app opens its last office at
# start (user://offices.cfg).
#
# Godot's exit status alone does not say a test passed. A test passes when all of these hold:
# - Godot ends with status 0 within the time limit;
# - its script loads: a --script run whose script does not compile ends at once, with status 0 (Godot 4.7);
# - its log has no SCRIPT ERROR (a parse error is one too) and no Parse Error: an error stops only the function it
#   happens in, and the test may go on to its end and pass, with the checks after the error never run;
# - it prints its own final line, "<name>: N checks, M failed" (or "N checks, ok"), with no failed check: a test
#   that stops before its end has none.
set -u
cd "$(dirname "$0")/.." || exit 2
: "${GODOT:?set GODOT to the Godot binary}"
LIMIT=${TEST_LIMIT_S:-300}
names=("$@")
if [ ${#names[@]} -eq 0 ]; then
  for f in tests/test_*.gd; do names+=("$(basename "$f" .gd)"); done
fi

# Why a test failed, from its exit status, its log and its final line; nothing when it passed.
why_failed() {
  local code=$1 log=$2 name=$3 last=$4 err
  if [ "$code" -eq 142 ]; then echo "no end within $LIMIT s"; return; fi
  if [ "$code" -ne 0 ]; then echo "exit $code"; return; fi
  if grep -q "Failed to load script" "$log"; then echo "its script did not load"; return; fi
  err=$(grep -m 1 -E "SCRIPT ERROR|Parse Error" "$log")
  if [ -n "$err" ]; then echo "a script error: ${err:0:160}"; return; fi
  if [ -z "$last" ]; then echo "no final line (\"$name: N checks, ...\"): it stopped before its end"; return; fi
  if grep -q -E "(^|[^0-9])[1-9][0-9]* failed" <<< "$last"; then echo "its final line counts failed checks"; return; fi
}

failed=()
home=""
trap '[ -z "$home" ] || rm -rf "$home"' EXIT
for t in "${names[@]}"; do
  name=$(basename "$t")
  if [ -f "tests/$t.tscn" ]; then run=("res://tests/$t.tscn"); else run=(--script "res://tests/$t.gd"); fi
  log="build/test-logs/$t.log"
  mkdir -p "$(dirname "$log")"
  # its real path: macOS's temporary folder is behind a link (/var is /private/var), and Godot's DirAccess reads a
  # folder of user:// whose real path does not start with the user folder's as the folder it was in before
  home=$(mktemp -d "${TMPDIR:-/tmp}/agent-office-test.XXXXXX") && home=$(cd "$home" && pwd -P) || exit 2
  start=$SECONDS
  # a script that fails to compile leaves Godot running: the alarm ends it as a failure
  HOME="$home" APPDATA="$home" XDG_DATA_HOME="$home" \
    perl -e "alarm $LIMIT; exec @ARGV" "$GODOT" --headless --path . "${run[@]}" > "$log" 2>&1 < /dev/null
  code=$?
  rm -rf "$home"
  home=""
  last=$(grep -E "^$name: [0-9]+ checks" "$log" | tail -1)
  why=$(why_failed "$code" "$log" "$name" "$last")
  if [ -n "$why" ]; then
    failed+=("$t")
    echo "FAIL $t ($why; $((SECONDS - start)) s) ${last}"
    grep -E "FAIL|SCRIPT ERROR|Parse Error|^ERROR" "$log" | head -20
    tail -n 5 "$log"
  else
    echo "ok   $t ($((SECONDS - start)) s) ${last}"
  fi
done
if [ ${#failed[@]} -gt 0 ]; then
  echo "${#failed[@]} of ${#names[@]} tests failed: ${failed[*]}"
  exit 1
fi
echo "all ${#names[@]} tests passed"
