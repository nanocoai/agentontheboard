#!/bin/bash
# SPDX-License-Identifier: Apache-2.0
# club.sh <padel|soccer> [config] : the real Office Server with a made-up club, on this computer only (padel 8494, soccer 8495).
here=$(cd "$(dirname "$0")/.." && pwd); club=${1:-padel}; exec "$here/../tools/office.sh" "${2:-$here/dev/$club.yaml}"
