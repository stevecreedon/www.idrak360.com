#!/usr/bin/env bash
# Builds the site and publishes it to https://www.idrak360.com.
#
# Usage: AWS_PROFILE=<profile> site/bin/publish.sh
#
# The bucket comes from SITE_BUCKET, or else from the site_bucket output of the
# Terraform stack in infra/site. If this stops with an error, fix the cause and
# run it again: every run uploads the whole site.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

# Pages are cached by CloudFront for this many seconds, so a change is live
# within a minute and no cache has to be cleared.
page_cache=60
brief="public, max-age=0, s-maxage=$page_cache, must-revalidate"

step="Starting"
tmp=$(mktemp -d)
finish() {
    local status=$?
    rm -rf "$tmp"
    ((status == 0)) || echo "publish: FAILED at step: $step" >&2
    exit "$status"
}
trap finish EXIT

begin() {
    step=$1
    echo "== $step"
}
fail() {
    echo "publish: $1" >&2
    exit 1
}

begin "Check the tools"
for tool in go node npm aws; do
    command -v "$tool" >/dev/null 2>&1 || fail "$tool is not installed. See README.md."
done
bin/hugo version || fail "the right version of Hugo is not available."

begin "Find the site bucket"
bucket=${SITE_BUCKET:-}
if [[ -z "$bucket" ]]; then
    bucket=$(terraform -chdir=../infra/site output -raw site_bucket) \
        || fail "cannot read the bucket name from Terraform. Set SITE_BUCKET, or run terraform init in infra/site."
fi
# Terraform prints a warning, not a name, when there is no output yet.
[[ "$bucket" =~ ^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$ ]] || fail "'$bucket' is not a bucket name."
# Publishing removes files it does not know, which would empty any other
# bucket. Terraform puts this tag on the site bucket only.
tag=$(aws s3api get-bucket-tagging --bucket "$bucket" --query "TagSet[?Key=='Site'].Value" --output text) \
    || fail "cannot read the tags of bucket '$bucket', so it may not be the site bucket."
[[ "$tag" == www.idrak360.com ]] \
    || fail "bucket '$bucket' does not have the tag Site=www.idrak360.com, so it is not the site bucket."

begin "Build and test the site"
npm ci --ignore-scripts --no-audit --no-fund
npm run check

# Files whose name holds a hash of their content never change, so they can be
# cached for a year. All others keep their name and are cached briefly.
begin "Sort the files"
mkdir "$tmp/hashed" "$tmp/named" "$tmp/pages"
(cd public && find . -type f | sed 's|^\./||') | sort >"$tmp/built"
while IFS= read -r file; do
    if [[ "$file" =~ (\.[0-9a-f]{64}|_hu_[0-9a-f]{16})\.[a-z0-9]+$ ]]; then kind=hashed
    elif [[ "$file" == *.html ]]; then kind=pages
    else kind=named; fi
    mkdir -p "$tmp/$kind/$(dirname "$file")"
    cp "public/$file" "$tmp/$kind/$file"
done <"$tmp/built"

# Pages go last, so they never refer to a file that is not there yet.
begin "Upload scripts, styles and images"
aws s3 cp "$tmp/hashed" "s3://$bucket/" --recursive --no-progress \
    --cache-control "public, max-age=31536000, immutable"
begin "Upload files that keep their name"
aws s3 cp "$tmp/named" "s3://$bucket/" --recursive --no-progress \
    --cache-control "$brief"
begin "Upload pages"
aws s3 cp "$tmp/pages" "s3://$bucket/" --recursive --no-progress \
    --cache-control "$brief"

begin "Remove files that are no longer in the site"
aws s3api list-objects-v2 --bucket "$bucket" --query 'Contents[].Key' --output json >"$tmp/keys.json"
node -e '
    const { readFileSync } = require("node:fs");
    const [keys, built] = process.argv.slice(1).map((name) => readFileSync(name, "utf8"));
    const keep = new Set(built.split("\n"));
    for (const key of JSON.parse(keys) ?? []) if (!keep.has(key)) console.log(key);
' "$tmp/keys.json" "$tmp/built" >"$tmp/old"
if [[ -s "$tmp/old" ]]; then
    echo "Waiting $page_cache seconds, until no cached page uses them."
    sleep "$page_cache"
    while IFS= read -r key; do
        aws s3api delete-object --bucket "$bucket" --key "$key" >/dev/null
        echo "removed: $key"
    done <"$tmp/old"
fi

echo "publish: done. Changes are live on https://www.idrak360.com within about a minute."
