#!/usr/bin/env bash
# Runs every script test at the same time, and fails if any of them does.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
pids=()
for test in *.test.sh; do
    ./"$test" &
    pids+=($!)
done
status=0
for pid in "${pids[@]}"; do
    wait "$pid" || status=1
done
exit $status
