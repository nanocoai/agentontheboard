#!/bin/bash
# SPDX-License-Identifier: Apache-2.0
# office.sh [config] : the real Office Server with the made-up test office, on this computer only (port 8490).
cd "$(dirname "$0")/../../server" || exit 1; export OFFICE_DEMO_SECRET=${OFFICE_DEMO_SECRET:-demo-only-not-a-secret}
run() { if command -v fnm >/dev/null; then exec fnm exec --using 24 -- "$@"; else exec "$@"; fi; }
run node src/main.ts --host 127.0.0.1 --config "${1:-../web/dev/office.yaml}"
