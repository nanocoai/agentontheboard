# screens-close.sh : source it after turn.sh, with the name of the test browser in $s. However the script ends, its browser ends too: on
# a busy computer "close" alone sometimes leaves it running at full speed. It only ever stops the browser of this one session.
shut() { local d l; d=$(cat "$HOME/.agent-browser/$s.pid" 2>/dev/null); l=$([ -n "$d" ] && pgrep -P "$d"); agent-browser --session "$s" close >/dev/null 2>&1; [ -n "$l" ] && { sleep 1; kill $l 2>/dev/null; }; turn_over; }
trap shut EXIT; trap 'exit 1' INT TERM HUP
