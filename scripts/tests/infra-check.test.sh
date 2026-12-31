#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
source "$here/lib.sh"

# A copy of check.sh in an otherwise empty infra directory.
new_infra() {
    mkdir -p "$TMP/$1"
    cp "$here/../../infra/check.sh" "$TMP/$1/"
}

new_infra empty
expect pass "all checks passed" "no stacks passes" "$TMP/empty/check.sh"

new_infra good
mkdir -p "$TMP/good/stack/tests" "$TMP/good/stack/functions"
echo 'resource "terraform_data" "a" {}' >"$TMP/good/stack/main.tf"
printf 'run "a" {\n  command = plan\n}\n' >"$TMP/good/stack/tests/a.tftest.hcl"
echo 'require("node:test")("ok", () => {})' >"$TMP/good/stack/functions/a.test.js"
expect pass "== function tests" "a valid stack and function pass" "$TMP/good/check.sh"
expect pass "1 passed" "the stack's Terraform tests run" "$TMP/good/check.sh"

new_infra unformatted
mkdir "$TMP/unformatted/stack"
echo 'resource   "terraform_data" "a" {}' >"$TMP/unformatted/stack/main.tf"
expect fail "need formatting" "unformatted Terraform fails" "$TMP/unformatted/check.sh"

new_infra invalid
mkdir "$TMP/invalid/stack"
echo 'resource "terraform_data" "a" { nonsense = 1 }' >"$TMP/invalid/stack/main.tf"
expect fail "nonsense" "invalid Terraform fails" "$TMP/invalid/check.sh"

new_infra failing
mkdir -p "$TMP/failing/stack/tests"
printf 'output "n" {\n  value = 1\n}\n' >"$TMP/failing/stack/main.tf"
cat >"$TMP/failing/stack/tests/a.tftest.hcl" <<'T'
run "a" {
  command = plan
  assert {
    condition     = output.n == 2
    error_message = "one is not two"
  }
}
T
expect fail "one is not two" "a failing Terraform test fails" "$TMP/failing/check.sh"

new_infra function
echo 'require("node:test")("no", () => { throw new Error("broken") })' >"$TMP/function/a.test.js"
expect fail "broken" "a failing function test fails" "$TMP/function/check.sh"

new_infra credentials
mkdir -p "$TMP/credentials/functions"
cat >"$TMP/credentials/functions/a.test.js" <<'T'
require("node:test")("no credentials", () => {
  if (process.env.AWS_PROFILE || process.env.AWS_SECRET_ACCESS_KEY) throw new Error("visible");
});
T
expect pass "all checks passed" "AWS credentials are hidden from tests" \
    env AWS_PROFILE=owner AWS_SECRET_ACCESS_KEY=x "$TMP/credentials/check.sh"

finish
