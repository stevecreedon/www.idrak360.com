#!/usr/bin/env bash
# Checks everything under infra/: format, validity and tests of each Terraform
# stack, and the unit tests of any CloudFront Functions. Needs no AWS access.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

# Hide the owner's AWS credentials, so a test that forgets to use a mock
# provider fails instead of creating real resources.
unset AWS_PROFILE AWS_DEFAULT_PROFILE AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY \
    AWS_SESSION_TOKEN AWS_ROLE_ARN AWS_WEB_IDENTITY_TOKEN_FILE \
    AWS_CONTAINER_CREDENTIALS_RELATIVE_URI AWS_CONTAINER_CREDENTIALS_FULL_URI
export AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null
export AWS_EC2_METADATA_DISABLED=true

# Separate from the stack's own .terraform, so checking a stack does not
# disconnect it from its real state.
export TF_DATA_DIR=.terraform/check

echo "== terraform fmt"
terraform fmt -check -recursive . \
    || { echo "Files above need formatting: terraform fmt -recursive infra" >&2; exit 1; }

for dir in */; do
    stack=${dir%/}
    compgen -G "$stack/*.tf" >/dev/null || continue
    echo "== $stack"
    terraform -chdir="$stack" init -backend=false -input=false -lockfile=readonly
    terraform -chdir="$stack" validate
    terraform -chdir="$stack" test
done

tests=()
while IFS= read -r file; do
    tests+=("$file")
done < <(find . \( -name .terraform -o -name node_modules \) -prune \
    -o -type f \( -name '*.test.js' -o -name '*.test.mjs' \) -print)
if ((${#tests[@]})); then
    echo "== function tests"
    node --test "${tests[@]}"
fi

echo "infra: all checks passed."
