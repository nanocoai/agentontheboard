#!/bin/bash
# The test runner's own checks: tests/run.sh runs the stand-in tests in this folder, and must say that the one that
# reaches its end with every check passed passed, and that each of the others failed, and why. CI runs this before
# the client's tests. The folder has a .gdignore: Godot's import and the exports leave these files out.
#   GODOT=/path/to/Godot client/tests/runner/check.sh
set -u
cd "$(dirname "$0")/../.." || exit 2
: "${GODOT:?set GODOT to the Godot binary}"
checks=0
failed=0

# expect <stand-in> ok|fail [<words the runner's line must have>] [<time limit, s>]
expect() {
  local name=$1 want=$2 words=${3:-} limit=${4:-60} out code line
  out=$(TEST_LIMIT_S=$limit tests/run.sh "runner/$name" 2>&1)
  code=$?
  line=$(grep -E "^(ok   |FAIL )runner/$name " <<< "$out" | head -1)
  checks=$((checks + 1))
  if [ "$want" = ok ] && [ $code -eq 0 ] && [ "${line:0:3}" = "ok " ]; then
    echo "ok: $name passes"
  elif [ "$want" = fail ] && [ $code -ne 0 ] && [ "${line:0:5}" = "FAIL " ] && grep -q -F -- "$words" <<< "$line"; then
    echo "ok: $name fails ($words)"
  else
    failed=$((failed + 1))
    echo "FAIL $name: want $want${words:+ ($words)}; the runner said (exit $code):"
    echo "$out" | head -20
  fi
}

expect test_passes ok
expect test_stops_early fail "a script error: SCRIPT ERROR"
expect test_parse_error fail "a script error: SCRIPT ERROR: Parse Error"
expect test_no_final_line fail "no final line"
expect test_counts_failed fail "its final line counts failed checks"
expect test_never_ends fail "no end within 5 s" 5
# a test whose own script does not parse: written here, so no broken script is kept in the project
broken=tests/runner/test_not_loading.gd
trap 'rm -f "$broken"' EXIT
printf 'extends SceneTree\n\nfunc _initialize(:\n\tquit(0)\n' > "$broken"
expect test_not_loading fail "its script did not load"
# a test's home folder is its own: its user:// files are in it (never the app's on this computer, whose list of recent
# offices the app opens at start), and the folder is gone after the test
expect test_own_home ok
log=build/test-logs/runner/test_own_home.log
home=$(sed -n 's/^home: //p' "$log" | head -1)
files=$(sed -n 's/^user files: //p' "$log" | head -1)
checks=$((checks + 1))
if [ -n "$home" ] && [ "$home" != "$HOME" ] && [ "${files#"$home"/}" != "$files" ] && [ ! -e "$home" ]; then
  echo "ok: test_own_home has a home folder of its own, with its user files, and it is gone after the test"
else
  failed=$((failed + 1))
  there=$([ -e "$home" ] && echo yes || echo no)
  echo "FAIL test_own_home: home \"$home\" (the runner's: \"$HOME\"), user files \"$files\", still there: $there"
fi

echo "runner checks: $checks checks, $failed failed"
[ $failed -eq 0 ]
