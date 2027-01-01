#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
source "$here/lib.sh"
check=$here/../check-secrets.sh

git_in() {
    local repo=$1
    shift
    git -C "$repo" -c user.name=Test -c user.email=test@example.com \
        -c commit.gpgsign=false -c core.hooksPath=/dev/null "$@"
}

new_repo() {
    git init -q -b main "$TMP/$1"
    commit_file "$1" README.md hello
}

commit_file() {
    mkdir -p "$(dirname "$TMP/$1/$2")"
    printf '%s\n' "$3" >"$TMP/$1/$2"
    git_in "$TMP/$1" add -A
    git_in "$TMP/$1" commit -q -m "Add $2"
}

new_repo clean
expect pass "no credentials" "a clean repository passes" "$check" "$TMP/clean"

# Joined here so this file does not itself look like it holds a key.
fake_key="AKIA""Z7Q2W5X3R6T4Y2V5"
new_repo key
commit_file key config.txt "aws_access_key_id = $fake_key"
git_in "$TMP/key" rm -q config.txt
git_in "$TMP/key" commit -q -m "Remove config.txt"
expect fail "possible credentials" "a deleted AWS key is found" "$check" "$TMP/key"

new_repo state
commit_file state infra/terraform.tfstate '{}'
git_in "$TMP/state" rm -q infra/terraform.tfstate
git_in "$TMP/state" commit -q -m "Remove state"
expect fail "infra/terraform.tfstate" "a deleted state file is found" "$check" "$TMP/state"

new_repo backup
git_in "$TMP/backup" switch -q -c other
commit_file backup terraform.tfstate.backup '{}'
git_in "$TMP/backup" switch -q main
expect fail "terraform.tfstate.backup" "a state backup on another branch is found" "$check" "$TMP/backup"

new_repo plan
commit_file plan infra/tfplan x
git_in "$TMP/plan" rm -q infra/tfplan
git_in "$TMP/plan" commit -q -m "Remove plan"
expect fail "infra/tfplan" "a deleted plan file is found" "$check" "$TMP/plan"

new_repo merge
git_in "$TMP/merge" switch -q -c side
commit_file merge side.txt side
git_in "$TMP/merge" switch -q main
commit_file merge main.txt main
git_in "$TMP/merge" merge -q --no-ff --no-commit side
commit_file merge config.txt "aws_access_key_id = $fake_key"
git_in "$TMP/merge" rm -q config.txt
git_in "$TMP/merge" commit -q -m "Remove config.txt"
expect fail "in the git history" "a key added in a merge commit is found" "$check" "$TMP/merge"

expect fail "in the git history" "a key is found when git colours its output" \
    env GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=color.ui GIT_CONFIG_VALUE_0=always \
    "$check" "$TMP/key"
git_in "$TMP/key" config color.ui always
expect fail "in the git history" "a key is found when the repository sets colour" "$check" "$TMP/key"

new_repo nodiff
commit_file nodiff .gitattributes '*.txt -diff'
commit_file nodiff config.txt "aws_access_key_id = $fake_key"
git_in "$TMP/nodiff" rm -q config.txt
git_in "$TMP/nodiff" commit -q -m "Remove config.txt"
expect fail "in the git history" "a key in a file marked -diff is found" "$check" "$TMP/nodiff"

utf16() { printf '\xff\xfe'; printf 'aws_access_key_id = %s\n' "$fake_key" | iconv -f UTF-8 -t UTF-16LE; }
new_repo utf16
utf16 >"$TMP/utf16/config.txt"
expect fail "UTF-16" "a key in an uncommitted UTF-16 file is found" "$check" "$TMP/utf16"
git_in "$TMP/utf16" add -A
git_in "$TMP/utf16" commit -q -m "Add config.txt"
git_in "$TMP/utf16" rm -q config.txt
git_in "$TMP/utf16" commit -q -m "Remove config.txt"
expect fail "UTF-16" "a key in a deleted UTF-16 file is found" "$check" "$TMP/utf16"

new_repo message
git_in "$TMP/message" commit -q --allow-empty -m "Use aws_access_key_id = $fake_key"
expect fail "commit or tag message" "a key in a commit message is found" "$check" "$TMP/message"

new_repo tag
git_in "$TMP/tag" tag -a v1 -m "Use aws_access_key_id = $fake_key"
expect fail "commit or tag message" "a key in a tag message is found" "$check" "$TMP/tag"

new_repo uncommitted
echo "aws_access_key_id = $fake_key" >"$TMP/uncommitted/new.txt"
expect fail "not committed yet" "a key in a new file is found" "$check" "$TMP/uncommitted"
echo new.txt >"$TMP/uncommitted/.gitignore"
expect pass "no credentials" "a key in an ignored file is allowed" "$check" "$TMP/uncommitted"

new_repo staged
echo "aws_access_key_id = $fake_key" >"$TMP/staged/config.txt"
git_in "$TMP/staged" add -A
echo clean >"$TMP/staged/config.txt"
expect fail "in staged files" "a staged key since removed from the file is found" "$check" "$TMP/staged"

new_repo textconv
commit_file textconv .gitattributes '*.txt diff=hide'
git_in "$TMP/textconv" config diff.hide.textconv 'echo hidden #'
commit_file textconv config.txt "aws_access_key_id = $fake_key"
git_in "$TMP/textconv" rm -q config.txt
git_in "$TMP/textconv" commit -q -m "Remove config.txt"
expect fail "in the git history" "a key hidden by a textconv setting is found" "$check" "$TMP/textconv"

new_repo lock
echo "{\"resolved\": \"https://$fake_key@registry.example\"}" >"$TMP/lock/package-lock.json"
expect fail "a lock file" "a key in a new lock file is found" "$check" "$TMP/lock"
git_in "$TMP/lock" add -A
git_in "$TMP/lock" commit -q -m "Add package-lock.json"
git_in "$TMP/lock" rm -q package-lock.json
git_in "$TMP/lock" commit -q -m "Remove package-lock.json"
expect fail "a lock file" "a key in a deleted lock file is found" "$check" "$TMP/lock"

for name in logo.svg pnpm-lock.yaml yarn.lock go.sum; do
    new_repo "skipped-$name"
    commit_file "skipped-$name" "$name" "aws_access_key_id = $fake_key"
    git_in "$TMP/skipped-$name" rm -q "$name"
    git_in "$TMP/skipped-$name" commit -q -m "Remove $name"
    expect fail "a lock file, SVG" "a key in a deleted $name is found" "$check" "$TMP/skipped-$name"
done

new_repo names
echo x >"$TMP/names/a;touch RAN;echo |"
echo x >"$TMP/names/>RAN"
expect pass "no credentials" "unusual file names are read as files" "$check" "$TMP/names"
expect pass "" "a command in a file name is not run" test -z "$(find "$TMP" "$here/../.." -maxdepth 3 -name RAN)"

expect fail "in the git history" "GIT_DIR does not redirect the scan" \
    env GIT_DIR="$TMP/clean/.git" "$check" "$TMP/key"

git clone -q --depth 1 "file://$TMP/key" "$TMP/shallow"
expect fail "shallow clone" "a shallow clone is refused" "$check" "$TMP/shallow"

expect fail "gitleaks is not installed" "missing gitleaks is reported" \
    env PATH=/usr/bin:/bin "$check" "$TMP/clean"

finish
