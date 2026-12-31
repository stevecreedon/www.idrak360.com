#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
source "$here/lib.sh"

# --no-index judges the rules alone, even for files that are already tracked.
ignored() { git -C "$here" check-ignore -q --no-index "$here/../../$1"; }

for path in infra/site/terraform.tfstate infra/site/terraform.tfstate.backup \
    infra/site/site.tfplan infra/site/tfplan infra/site/terraform.tfvars \
    infra/site/a.auto.tfvars.json infra/site/.terraform/x infra/site/crash.log \
    .env site/.env.local .aws/credentials owner_accessKeys.csv credentials.csv \
    bob_credentials.csv rootkey.csv \
    site/node_modules/x site/public/index.html site/resources/x \
    site/hugo_stats.json site/.hugo_build.lock site/.tools/hugo .worktrees/x; do
    expect pass "" "$path is ignored" ignored "$path"
done
for path in infra/site/.terraform.lock.hcl infra/site/main.tf .env.example \
    infra/site/example.tfvars site/content/_index.md; do
    expect fail "" "$path is not ignored" ignored "$path"
done

finish
