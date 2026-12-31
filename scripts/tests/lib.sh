# Helpers for the script tests. Source this file, then call `finish` last.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
failures=0

# expect <pass|fail> <text the output must contain> <test name> <command...>
expect() {
    local want=$1 text=$2 name=$3 got=pass output
    shift 3
    output=$("$@" 2>&1) || got=fail
    if [[ $got == "$want" && $output == *"$text"* ]]; then
        echo "ok: $name"
    else
        echo "FAILED: $name (wanted $want with '$text', got $got)"
        sed 's/^/    /' <<<"$output"
        failures=$((failures + 1))
    fi
}

finish() {
    ((failures == 0)) || { echo "$failures failed"; exit 1; }
}
