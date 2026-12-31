#!/usr/bin/env bash
# Checks for credentials, and for Terraform state and plan files, in:
#   - the full git history on every branch, including files deleted later
#   - commit and tag messages
#   - files not committed yet, staged or not, except ignored ones
#
# Usage: scripts/check-secrets.sh [repository]   (default: this repository)
set -euo pipefail

fail() {
    echo "check-secrets: $1" >&2
    exit 1
}

# Git sets these when it runs hooks; they would point us at another repository.
# shellcheck disable=SC2046
unset $(git rev-parse --local-env-vars)
# gitleaks cannot read coloured diffs, and would find nothing in them.
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=color.ui GIT_CONFIG_VALUE_0=false

command -v gitleaks >/dev/null 2>&1 \
    || fail "gitleaks is not installed. Install it with: brew install gitleaks"
repo=$(git -C "${1:-$(dirname "${BASH_SOURCE[0]}")}" rev-parse --show-toplevel)
[[ $(git -C "$repo" rev-parse --is-shallow-repository) == false ]] \
    || fail "$repo is a shallow clone, so its full history cannot be checked. Run: git fetch --unshallow"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
files=$tmp/files staged=$tmp/staged
mkdir "$files" "$staged"

# The staged version of a file can differ from the one in the folder.
git -C "$repo" checkout-index --all --prefix="$staged/"

# Copy the tracked and new files, so ignored ones (node_modules) are skipped.
git -C "$repo" ls-files -coz --exclude-standard --deduplicate \
    | while IFS= read -r -d '' name; do
        [[ -f "$repo/$name" && ! -L "$repo/$name" ]] || continue
        mkdir -p "$files/$(dirname "$name")"
        cp "$repo/$name" "$files/$name"
    done

# -m lists files added by merge commits too; -z keeps unusual names intact.
names=$({
    git -C "$repo" log --all --full-history -m --name-only --format= -z
    git -C "$repo" ls-files -coz --exclude-standard
} | tr '\0' '\n' | sort -u)
terraform_files=$(grep -E '\.tfstate(\.[^/]*)?$|(^|[/.])tfplan$' <<<"$names" || true)
[[ -z "$terraform_files" ]] \
    || fail "Terraform state or plan files are in the git history or waiting to be committed:"$'\n'"$terraform_files"

scan() {
    local where=$1
    shift
    gitleaks "$@" --no-banner --redact --verbose \
        || fail "gitleaks found possible credentials in $where, or could not run."
}

# -m includes merge commits, --text files git treats as binary, and
# --no-textconv the committed text and not a converted version of it.
scan "the git history" git --log-opts="--all --full-history -m --text --no-textconv" "$repo"
scan "files not committed yet" dir "$files"
scan "staged files" dir "$staged"
{
    git -C "$repo" log --all --format=%B
    git -C "$repo" for-each-ref --format='%(contents)' refs/tags
} | scan "a commit or tag message" stdin

# gitleaks skips lock files, which can hold registry passwords, and cannot read
# UTF-16. Pass it their text directly, with the zero bytes of UTF-16 removed.
lock_files='(^|/)(package-lock\.json|npm-shrinkwrap\.json|go\.(mod|sum))$'
{
    git -C "$repo" rev-list --objects --all \
        | git -C "$repo" cat-file --batch='%(objecttype) %(objectsize) %(rest)' \
        | LOCK_FILES=$lock_files perl -e 'binmode STDIN; binmode STDOUT;
            while (defined(my $header = <STDIN>)) {
                my ($type, $size, $path) = $header =~ /^(\S+) (\d+) ?(.*)$/ or die "bad header";
                read(STDIN, my $data, $size + 1) == $size + 1 or die "short read";
                next unless $type eq "blob"
                    && ($path =~ /$ENV{LOCK_FILES}/ || $data =~ /^(?:\xff\xfe|\xfe\xff)/);
                $data =~ tr/\0//d; print $data, "\n";
            }'
    find "$tmp" -type f -exec env LOCK_FILES="$lock_files" perl -0777 -ne \
        'if ($ARGV =~ /$ENV{LOCK_FILES}/ || /^(?:\xff\xfe|\xfe\xff)/) { tr/\0//d; print $_, "\n" }' {} +
} | scan "a lock file or UTF-16 file" stdin

echo "check-secrets: no credentials, Terraform state or plan files found."
