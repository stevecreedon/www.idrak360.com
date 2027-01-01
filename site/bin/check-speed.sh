#!/usr/bin/env bash
# Measures how fast https://www.idrak360.com is on a phone: runs Lighthouse's
# mobile performance test three times, and passes if the middle score is 90 or
# higher.
#
# Usage: site/bin/check-speed.sh
#
# It is not part of the other checks or of publishing, because it is slow and
# the scores vary with the network. It needs Google Chrome; set CHROME_PATH if
# Chrome is not in the usual place. The first run downloads Lighthouse.
set -euo pipefail

url=https://www.idrak360.com/
lighthouse=lighthouse@13.9.1
# Lighthouse does not fix the versions of the packages it uses, so npm only
# accepts those published before this date. Move it when changing the version.
published_before=2027-01-01
lowest=90
runs=3

fail() {
    echo "check-speed: $1" >&2
    exit 1
}

chrome=${CHROME_PATH:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}
[[ -x "$chrome" ]] || fail "Google Chrome is not at '$chrome'. Install it, or set CHROME_PATH."
command -v npx >/dev/null 2>&1 || fail "Node.js is not installed. See README.md."

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# One after another: tests running together slow each other down.
for ((run = 1; run <= runs; run++)); do
    CHROME_PATH=$chrome npm_config_ignore_scripts=true \
        npm_config_before=$published_before \
        npx --yes "$lighthouse" "$url" \
        --only-categories=performance --form-factor=mobile \
        --chrome-flags="--headless=new" --no-enable-error-reporting \
        --quiet --output=json --output-path="$tmp/$run.json" >"$tmp/log" 2>&1 \
        || { cat "$tmp/log" >&2; fail "run $run failed."; }
    # There is no score when the page did not load properly.
    score=$(node -e '
        const { categories, runtimeError } = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
        const score = categories?.performance?.score;
        if (typeof score !== "number") {
            console.error(runtimeError?.message ?? "Lighthouse gave no score.");
            process.exit(1);
        }
        console.log(Math.round(score * 100));
    ' "$tmp/$run.json") || fail "run $run gave no score."
    echo "run $run: $score"
    echo "$score" >>"$tmp/scores"
done

middle=$(sort -n "$tmp/scores" | sed -n "$(((runs + 1) / 2))p")
echo "middle score: $middle (needs $lowest)"
((middle >= lowest)) || fail "the page is too slow on a phone."
