#!/bin/sh
# An office with made-up people on your own computer: this starts it and opens it in your browser. It needs Docker.
#   ./start.sh                     start it, open it, and close it again with Ctrl+C
#   ./start.sh -d                  start it, open it, and leave it running in the background
#   OFFICE_PORT=9000 ./start.sh    on another port than 8480
#   NO_OPEN=1 ./start.sh           without opening a browser
# The first time takes a few minutes, because it builds everything.
# To take it all away again: docker compose -f server/compose.yaml down -v
set -eu
cd "$(dirname "$0")"
url="http://localhost:${OFFICE_PORT:-8480}/world"
say() { printf '%s\n' "$@"; }
office() { docker compose -f server/compose.yaml "$@" </dev/null; }

case "${1:-}" in
  '') stay=yes ;;
  -d) stay= ;;
  *) sed -n '2,/^set /s/^# \{0,1\}//p' "$0"; [ "$1" = -h ] || [ "$1" = --help ] || exit 2; exit 0 ;;
esac

if ! command -v docker >/dev/null 2>&1; then
  say 'This needs Docker: https://docs.docker.com/get-started/get-docker/' 'Install it, start it, and run ./start.sh again.' >&2
  exit 1
fi
if ! why=$(docker version 2>&1 >/dev/null); then
  say "$why" '' 'Docker does not answer. Start it, and run ./start.sh again.' >&2
  exit 1
fi

# the browser of this computer; where there is none (a server, a test at GitHub), the address is enough
open_it() {
  [ -z "${NO_OPEN:-}${CI:-}${SSH_CONNECTION:-}" ] || return 0
  case "$(uname -s)" in
    Darwin) open "$url" ;;
    MINGW* | MSYS* | CYGWIN*) explorer.exe "$url" ;;
    *)
      if grep -qi microsoft /proc/version 2>/dev/null; then explorer.exe "$url"   # Linux inside Windows
      elif [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then xdg-open "$url" &
      fi ;;
  esac >/dev/null 2>&1 || true
}
close() {
  trap '' INT TERM HUP
  say '' 'Closing the office.' 2>/dev/null || true
  office stop >/dev/null 2>&1 || true
  say 'Closed. ./start.sh opens it again.' 2>/dev/null || true
  exit 0
}

[ -z "$stay" ] || trap close INT TERM HUP
say 'Starting your office. The first time takes a few minutes: this is the moment for a coffee.'
if ! office up --build --detach; then
  say '' 'The office did not start. The lines above say why.' 'Is its port taken? Then give it another one: OFFICE_PORT=8481 ./start.sh' >&2
  exit 1
fi
tries=0
# (Git Bash on Windows would turn a path in these words into a path of Windows, so there is none)
until office exec -T office wget -q --spider http://127.0.0.1:8080/healthz >/dev/null 2>&1; do
  tries=$((tries + 1))
  if [ "$tries" -ge 60 ]; then
    office logs --tail 40 office
    say '' 'The office does not answer. Its last words are above.' >&2
    exit 1
  fi
  sleep 1
done

say '' "Your office is open: $url" 'You are Alice there. Somebody waits for your answer.'
open_it
if [ -z "$stay" ]; then
  say 'It runs in the background. To close it: docker compose -f server/compose.yaml stop'
  exit 0
fi
say 'Ctrl+C closes it.'
docker wait "$(office ps -q office)" >/dev/null 2>&1 || true
close   # however the waiting ended
