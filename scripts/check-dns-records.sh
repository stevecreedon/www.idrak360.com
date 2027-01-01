#!/usr/bin/env bash
# Checks that the DNS records this repository must not touch are intact. The
# Route 53 zone is managed elsewhere and also serves the apps and email.
# Asks each name server the .com registry lists, so caches cannot hide a change.
#
# Usage: scripts/check-dns-records.sh
set -euo pipefail

zone=idrak360.com

# <name> <type> <value>, one line per value. If the owner of a record changes
# it on purpose, update it here.
expected() {
    cat <<'RECORDS'
idrak360.com TXT v=spf1 include:mailgun.org ~all
app.idrak360.com CNAME mechanistic-buzzard-drefdte9lvq6lxv7j9rv38qe.herokudns.com.
demo.idrak360.com CNAME objective-yutyrannus-tl2ef4vh1mvan3e6v6im4qh7.herokudns.com.
riverside.idrak360.com CNAME mighty-oasis-sd24nwo1g27jw8izqcsr9fnh.herokudns.com.
sandbox.idrak360.com CNAME sleepy-oviraptor-iyhzpqu650tf7hn507n7tkdv.herokudns.com.
sats.idrak360.com CNAME terrestrial-kingfisher-gp6n4wxe11dh5nj263ihmzhw.herokudns.com.
email.idrak360.com MX 10 mxa.eu.mailgun.org.
email.idrak360.com MX 10 mxb.eu.mailgun.org.
email.idrak360.com TXT v=spf1 include:mailgun.org ~all
email._domainkey.idrak360.com TXT k=rsa; p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCo8ksDgA7dlpbiTssFFO0gziSaJKDltQN/2lfesoJy+qDXfgh/eBe2PGGsnpuvvVtvmV958YpJl85GW8qbwPhCE9m+1HMLdfQyFtM5Y8U6da4PNXbfm+YL6TTbb/ynZdOjOsZ6WpHd/+awE+3uj28cEGBxeiiJmo7S1nmY1iCwQQIDAQAB
s1._domainkey.email.idrak360.com TXT k=rsa; p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQClRRNctchjF2Xj5yk1mCBCXzhqzlLQYzgaCGr7WpiiD4OVmwt4nHHTnwvVVz7lr/pJTqCgZCTpq4ViVKzHHGkZogVqVA/J6swZOHQrgyaKIVW5B5FiSnsScftawYloofMh9Nwjc4IbNr5tddyqgS6iBgxGjAKM5GF8y/faSp8SowIDAQAB
_dmarc.email.idrak360.com TXT v=DMARC1; p=none; pct=100; fo=1; ri=3600; rua=mailto:f2651023@dmarc.mailgun.org,mailto:x7w5ttzxphm@inbox.ondmarc.com; ruf=mailto:f2651023@dmarc.mailgun.org,mailto:x7w5ttzxphm@inbox.ondmarc.com;
RECORDS
}

# query <section> <type> <name> @<server> [dig options]: the values in that
# section, sorted. Long TXT values arrive as several quoted parts, which are
# joined. Fails if the server is unreachable, refuses or reports an error; an
# answer that the record does not exist is a success with no output.
query() {
    local section=$1 type=$2 name=$3 output status
    shift 3
    output=$(dig +noall +comments +answer +authority +time=5 +tries=2 "$type" "$name" "$@" 2>&1) || true
    status=$(sed -n 's/^;; ->>HEADER<<-.* status: \([A-Z]*\),.*/\1/p' <<<"$output" | tail -n 1)
    if [[ "$status" != NOERROR && "$status" != NXDOMAIN ]]; then
        echo "${status:-no answer}"
        return 1
    fi
    awk -v section=";; $section SECTION:" -v type="$type" -v name="$name." '
        /^;;/ { inside = ($0 == section); next }
        inside && !/^;/ && $4 == type && tolower($1) == tolower(name) {
            sub(/^[^ \t]+[ \t]+[^ \t]+[ \t]+[^ \t]+[ \t]+[^ \t]+[ \t]+/, ""); print
        }' <<<"$output" \
        | sed -e 's/" "//g' -e 's/^"//' -e 's/"$//' | sort
}

command -v dig >/dev/null 2>&1 || { echo "check-dns-records: dig is not installed." >&2; exit 1; }

# Ask the .com registry which name servers are in charge, not a cache.
if ! servers=$(query AUTHORITY NS "$zone" @a.gtld-servers.net +norecurse); then
    echo "check-dns-records: cannot look up the name servers for $zone: $servers" >&2
    exit 1
fi
[[ -n "$servers" ]] || { echo "check-dns-records: no name servers found for $zone." >&2; exit 1; }

problems=0
while read -r name type; do
    want=$(expected | awk -v n="$name" -v t="$type" \
        '$1 == n && $2 == t { sub(/^[^ ]+ [^ ]+ /, ""); print }' | sort)
    for server in $servers; do
        if ! got=$(query ANSWER "$type" "$name" "@$server"); then
            problems=$((problems + 1))
            echo "NOT CHECKED: $name $type at $server ($got)"
            continue
        fi
        [[ "$got" == "$want" ]] && continue
        problems=$((problems + 1))
        if [[ -z "$got" ]]; then echo "MISSING: $name $type at $server"
        else echo "DIFFERENT: $name $type at $server"; fi
        printf '  expected: %s\n' "${want//$'\n'/, }"
        printf '  found:    %s\n' "${got//$'\n'/, }"
    done
done < <(expected | awk '{ print $1, $2 }' | sort -u)

((problems == 0)) || { echo "check-dns-records: $problems problems found." >&2; exit 1; }
echo "check-dns-records: all protected records are intact."
