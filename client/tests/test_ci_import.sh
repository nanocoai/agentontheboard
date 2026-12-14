#!/bin/bash
# Checks client/tools/ci_import.sh, CI's import with a time limit for each try, with a stand-in for Godot that does
# what each case says at each start: imports (exit 0), fails (exit 3), hangs (a TERM stops it) or hangs ignoring TERM
# (only a KILL stops it). An import that passes or fails at once is tried once; one that hangs is stopped at the limit
# and tried once more, which passes, or fails at a second hang; each try keeps its whole output in a log of its own.
# Under half a minute (a try that hangs gets a 2 s limit and a 2 s grace).
#   client/tests/test_ci_import.sh
# shellcheck disable=SC2016 # a check's condition in single quotes, for eval when it is checked
set -u
here=$(cd "$(dirname "$0")" && pwd)
script=$here/../tools/ci_import.sh
work=$(mktemp -d "${TMPDIR:-/tmp}/test-ci-import.XXXXXX") || exit 2
trap 'case "$work" in */test-ci-import.*) rm -rf "$work" ;; esac' EXIT
checks=0
failed=0

# The stand-in: start n does what line n of $work/plan says. It runs no other program before it has printed its lines:
# one that hangs is stopped little more than a second after its start, also on a slow machine.
cat > "$work/godot" <<'GODOT'
#!/bin/bash
work=${0%/*}
read -r n < "$work/starts"
n=$((n + 1))
echo "$n" > "$work/starts"
for ((i = 0; i < n; i++)); do read -r how; done < "$work/plan"
[ "$how" = hangs-past-term ] && trap '' TERM
echo "args: $*"
echo "[  50% ] reimport | picture_$n.png"
case "$how" in
  imports) echo "[ DONE ] import"; exit 0 ;;
  fails) echo "ERROR: cannot import picture_$n.png"; exit 3 ;;
  *) while :; do sleep 1; done ;;
esac
GODOT
chmod +x "$work/godot"

check() {  # <what> <condition...>
  local what=$1
  shift
  checks=$((checks + 1))
  if "$@"; then
    [ -n "${TEST_VERBOSE:-}" ] && echo "ok: $what"
  else
    failed=$((failed + 1))
    echo "FAIL: $what"
    echo "$out" | sed 's/^/  | /' | tail -30
  fi
}
has() { grep -q -F -- "$1" <<< "$out"; }
logged() { grep -q -F -- "$2" "$work/imp-$1.log" 2>/dev/null; }

# run <plan...>: one import with that plan; its output in $out, its status in $code. A try that hangs gets 2 s, the
# others, which end by themselves, two minutes: no machine is that slow.
run() {
  local limits=() how
  for how in "$@"; do
    case "$how" in hangs*) limits+=(2) ;; *) limits+=(120) ;; esac
  done
  rm -f "$work"/imp-*.log
  echo 0 > "$work/starts"
  printf '%s\n' "$@" > "$work/plan"
  out=$(cd "$work" && GODOT="$work/godot" CI_IMPORT_GRACE_S=2 "$script" imp "${limits[@]}" 2>&1)
  code=$?
  starts=$(cat "$work/starts")
}

run imports
check "an import that passes passes" [ "$code" -eq 0 ]
check "it is tried once" [ "$starts" -eq 1 ]
check "with Godot's import of the project" logged 1 "args: --headless --path $(cd "$here/.." && pwd) --import"
check "its log keeps Godot's whole output" logged 1 "[ DONE ] import"
check "and no second log" [ ! -e "$work/imp-2.log" ]
check "the first line names the machine" eval 'head -1 <<< "$out" | grep -q -E "^(Mac|CPU): .+, [0-9]+ CPUs, [0-9]+ GB$"'
check "it prints the end of the import and its time" eval 'has "[ DONE ] import" && has "the import took 0 min"'

run fails imports
check "an import that fails fails" [ "$code" -ne 0 ]
check "at once, without a second try" [ "$starts" -eq 1 ]
check "and says so, with its exit status and its log" has "::error::the import failed (exit 3,"
check "its output is printed and kept" eval 'has "ERROR: cannot import picture_1.png" && logged 1 "ERROR: cannot import picture_1.png"'

run hangs imports
check "an import that hangs once, then passes, passes" [ "$code" -eq 0 ]
check "after a second try" [ "$starts" -eq 2 ]
check "the first try is stopped, with a warning" has "::warning::the import was still running after 2 s (try 1), so it was stopped"
check "its log keeps what it printed and says when it was stopped" \
  eval 'logged 1 "reimport | picture_1.png" && logged 1 "[ci_import] still importing after 2 s: stopped"'
check "the second try's log is its own" eval 'logged 2 "[ DONE ] import" && ! logged 2 "picture_1.png"'
check "the stop marks stay out of the printed lines" eval '! has "[ci_import]"'

run hangs hangs
check "an import that hangs twice fails" [ "$code" -ne 0 ]
check "after two tries" [ "$starts" -eq 2 ]
check "and says so" has "::error::the import was still running at both tries, the second time after 2 s"
check "both logs are kept" eval 'logged 1 "picture_1.png" && logged 2 "picture_2.png"'

run hangs-past-term imports
check "a try that ignores TERM is killed, and the second try passes" eval '[ "$code" -eq 0 ] && [ "$starts" -eq 2 ]'

echo "ci_import checks: $checks checks, $failed failed"
[ "$failed" -eq 0 ]
