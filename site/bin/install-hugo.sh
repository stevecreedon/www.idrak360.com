#!/usr/bin/env bash
# Installs the pinned Hugo release into site/.tools, for this repository only.
# A Hugo installed by Homebrew is not touched.
#
# Usage: site/bin/install-hugo.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
source bin/hugo-release.sh

fail() {
    echo "install-hugo: $1" >&2
    exit 1
}

if is_pinned_hugo "$HUGO_DIR/hugo"; then
    echo "install-hugo: Hugo $HUGO_VERSION extended is already installed."
    exit 0
fi

case "$(uname -s)-$(uname -m)" in
    Darwin-*) package=darwin-universal.pkg sha256=$HUGO_SHA256_DARWIN_UNIVERSAL ;;
    Linux-x86_64) package=linux-amd64.tar.gz sha256=$HUGO_SHA256_LINUX_AMD64 ;;
    Linux-aarch64 | Linux-arm64) package=linux-arm64.tar.gz sha256=$HUGO_SHA256_LINUX_ARM64 ;;
    *) fail "no pinned Hugo release for $(uname -s) on $(uname -m)." ;;
esac
file=hugo_extended_${HUGO_VERSION}_$package

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
curl --fail --silent --show-error --location --output "$tmp/$file" \
    "https://github.com/gohugoio/hugo/releases/download/v$HUGO_VERSION/$file" \
    || fail "cannot download $file."
echo "$sha256  $tmp/$file" | shasum -a 256 --check --status \
    || fail "$file does not match its published checksum. Nothing was installed."

# Unpacking the macOS package needs no administrator rights and installs
# nothing outside this folder.
if [[ "$package" == *.pkg ]]; then
    pkgutil --expand-full "$tmp/$file" "$tmp/package" || fail "cannot unpack $file."
    hugo=$tmp/package/Payload/hugo
else
    tar -xzf "$tmp/$file" -C "$tmp" hugo || fail "cannot unpack $file."
    hugo=$tmp/hugo
fi
is_pinned_hugo "$hugo" || fail "the downloaded Hugo does not run, or is not $HUGO_VERSION extended."
mkdir -p "$HUGO_DIR"
mv "$hugo" "$HUGO_DIR/hugo"
echo "install-hugo: installed Hugo $HUGO_VERSION extended in site/$HUGO_DIR."
