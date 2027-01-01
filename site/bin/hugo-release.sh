# The one Hugo release this site is built with. Sourced by install-hugo.sh and
# hugo. The checksums are from hugo_<version>_checksums.txt on the
# release page: https://github.com/gohugoio/hugo/releases
HUGO_VERSION=0.162.1
HUGO_SHA256_DARWIN_UNIVERSAL=ed246e094d3d5c54583ffcebd8c98529072f57901bd3b1bb2f1fdc968766f13d
HUGO_SHA256_LINUX_AMD64=e34160095b6a6406af857fe212f50e4451f67ed1276b9bb0de13d08754980118
HUGO_SHA256_LINUX_ARM64=f5531494dd573cfc142779894a9e3e414ab05626d6e0492cc06209dc783aaf39

# Where install-hugo.sh puts it, relative to site/. Ignored by git.
HUGO_DIR=.tools/hugo-$HUGO_VERSION

# is_pinned_hugo <path>: whether it is this version, in the extended edition.
is_pinned_hugo() {
    local version
    version=$("$1" version 2>/dev/null) || return 1
    [[ "$version" == "hugo v$HUGO_VERSION"[-+]*"+extended"* || "$version" == "hugo v$HUGO_VERSION+extended"* ]]
}
