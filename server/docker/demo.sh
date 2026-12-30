#!/bin/sh
# The example office, one word after the image's name (the Dockerfile puts this file on the PATH as `demo`):
#   docker run --rm -p 127.0.0.1:8480:8080 <image> demo
# Made-up people and no sign-in: whoever opens it may be anybody in it, so keep it on your own computer.
# OFFICE_DEMO_SECRET signs the webhook posts that the example sends to itself; it is not a secret.
export OFFICE_DEMO_SECRET="${OFFICE_DEMO_SECRET:-demo-only-not-a-secret}"
exec node /app/server/docker/start.ts --config /app/server/examples/office.demo.yaml --host 0.0.0.0 "$@"
