#!/bin/sh
set -eu
dir=$(mktemp -d)
cp loadtests/flight-ws.js "$dir/"
node loadtests/flight-local.cjs "$dir/pilots.json" &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; wait "$pid" || true; rm -f "$dir/pilots.json" "$dir/flight-ws.js"; rmdir "$dir"' EXIT
tries=0
until curl -fsS http://127.0.0.1:4198/api/health >/dev/null 2>&1; do
  tries=$((tries+1))
  [ "$tries" -lt 20 ] || exit 1
  sleep 1
done
kill -0 "$pid"
docker run --rm --add-host host.docker.internal:host-gateway -v "$dir:/scripts:ro" -e SESSION_SECONDS="${SESSION_SECONDS:-45}" grafana/k6 run --quiet /scripts/flight-ws.js
