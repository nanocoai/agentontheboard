#!/bin/bash
# Runs the client's Godot tests one by one, each alone and with a time limit, prints a line per test and fails when
# any test fails. A test is tests/test_<name>.gd: a scene (tests/test_<name>.tscn, for tests that use the app's
# autoloads) or a --script run. Import the project first (Godot --headless --path client --import).
#   GODOT=/path/to/Godot client/tests/run.sh               every test
#   GODOT=/path/to/Godot client/tests/run.sh test_emoji    some tests
# Each test's output goes to client/build/test-logs/<name>.log.
set -u
cd "$(dirname "$0")/.." || exit 2
: "${GODOT:?set GODOT to the Godot binary}"
LIMIT=${TEST_LIMIT_S:-300}
names=("$@")
if [ ${#names[@]} -eq 0 ]; then
  for f in tests/test_*.gd; do names+=("$(basename "$f" .gd)"); done
fi
mkdir -p build/test-logs
failed=()
for t in "${names[@]}"; do
  if [ -f "tests/$t.tscn" ]; then run=("res://tests/$t.tscn"); else run=(--script "res://tests/$t.gd"); fi
  log="build/test-logs/$t.log"
  start=$SECONDS
  # a script that fails to compile leaves Godot running: the alarm ends it as a failure
  perl -e "alarm $LIMIT; exec @ARGV" "$GODOT" --headless --path . "${run[@]}" > "$log" 2>&1 < /dev/null
  code=$?
  summary=$(grep -E "^$t: [0-9]+ checks" "$log" | tail -1)
  if [ $code -ne 0 ]; then
    failed+=("$t")
    echo "FAIL $t (exit $code, $((SECONDS - start)) s) ${summary}"
    grep -E "FAIL|SCRIPT ERROR|Parse Error|^ERROR" "$log" | head -20
    tail -n 5 "$log"
  else
    echo "ok   $t ($((SECONDS - start)) s) ${summary}"
  fi
done
if [ ${#failed[@]} -gt 0 ]; then
  echo "${#failed[@]} of ${#names[@]} tests failed: ${failed[*]}"
  exit 1
fi
echo "all ${#names[@]} tests passed"
