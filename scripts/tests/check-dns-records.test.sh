#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
source "$here/lib.sh"

# A stand-in for dig: takes the values from the file "<server>/<name>.<type>",
# falling back to "all/<name>.<type>".
mkdir -p "$TMP/bin"
cat >"$TMP/bin/dig" <<'D'
#!/usr/bin/env bash
args=() section=ANSWER server=
for arg in "$@"; do
    case $arg in +*) ;; @*) server=${arg#@} ;; *) args+=("$arg") ;; esac
done
type=${args[0]} name=${args[1]} status=NOERROR
[[ "$server" != a.gtld-servers.net ]] || section=AUTHORITY
echo ";; communications error to 192.0.2.1#53: timed out"
if [[ "$server" == "${BROKEN_SERVER:-none}" ]]; then
    [[ -n "${BROKEN_STATUS:-}" ]] || { echo ";; no servers could be reached"; exit 9; }
    status=$BROKEN_STATUS
fi
echo ";; Got answer:"
echo ";; ->>HEADER<<- opcode: QUERY, status: $status, id: 1"
echo ";; flags: qr aa; QUERY: 1"
[[ $status == NOERROR ]] || exit 0
echo
echo ";; $section SECTION:"
for dir in "$ANSWERS/$server" "$ANSWERS/all"; do
    [[ -f "$dir/$name.$type" ]] || continue
    while read -r value; do printf '%s.\t\t300\tIN\t%s\t%s\n' "$name" "$type" "$value"; done <"$dir/$name.$type"
    exit 0
done
D
chmod +x "$TMP/bin/dig"

answers() { mkdir -p "$TMP/$1/all" "$TMP/$1/ns2."; cp "$TMP/good/all/"* "$TMP/$1/all/"; }
check() { env PATH="$TMP/bin:$PATH" ANSWERS="$TMP/$1" "$here/../check-dns-records.sh"; }

key=$(grep -oE 'k=rsa; p=.*' "$here/../check-dns-records.sh")
mkdir -p "$TMP/good/all"
printf 'ns1.\nns2.\n' >"$TMP/good/all/idrak360.com.NS"
echo 'mechanistic-buzzard-drefdte9lvq6lxv7j9rv38qe.herokudns.com.' >"$TMP/good/all/app.idrak360.com.CNAME"
printf '10 mxb.eu.mailgun.org.\n10 mxa.eu.mailgun.org.\n' >"$TMP/good/all/email.idrak360.com.MX"
echo '"v=spf1 include:mailgun.org ~all"' >"$TMP/good/all/email.idrak360.com.TXT"
echo "\"$key\"" >"$TMP/good/all/email._domainkey.idrak360.com.TXT"
expect pass "all protected records are intact" "a full match passes, in any order" check good

answers split
echo "\"${key:0:100}\" \"${key:100}\"" >"$TMP/split/all/email._domainkey.idrak360.com.TXT"
expect pass "all protected records are intact" "a TXT value split into parts passes" check split

answers missing
rm "$TMP/missing/all/app.idrak360.com.CNAME"
expect fail "MISSING: app.idrak360.com CNAME at ns1." "a missing record fails" check missing

answers changed
echo '"v=spf1 -all"' >"$TMP/changed/all/email.idrak360.com.TXT"
expect fail "DIFFERENT: email.idrak360.com TXT at ns1." "a changed value fails" check changed

answers partial
echo '10 mxa.eu.mailgun.org.' >"$TMP/partial/all/email.idrak360.com.MX"
expect fail "DIFFERENT: email.idrak360.com MX" "losing one of two values fails" check partial

answers extra
echo '5 mx.example.com.' >>"$TMP/extra/all/email.idrak360.com.MX"
expect fail "DIFFERENT: email.idrak360.com MX" "an added value fails" check extra

answers one
echo 'other.example.com.' >"$TMP/one/ns2./app.idrak360.com.CNAME"
expect fail "DIFFERENT: app.idrak360.com CNAME at ns2." "a change on one name server fails" check one

broken() { env BROKEN_SERVER="$1" BROKEN_STATUS="$2" PATH="$TMP/bin:$PATH" ANSWERS="$TMP/$3" "$here/../check-dns-records.sh"; }
expect fail "NOT CHECKED: app.idrak360.com CNAME at ns2. (no answer)" "an unreachable name server fails" broken ns2. "" good
expect fail "NOT CHECKED: app.idrak360.com CNAME at ns2. (REFUSED)" "a refusal is not reported as a missing record" broken ns2. REFUSED good
expect fail "MISSING: app.idrak360.com CNAME at ns1." "problems are still listed when another server is unreachable" broken ns2. "" missing
expect fail "cannot look up the name servers for idrak360.com: SERVFAIL" "a failed registry lookup is reported" broken a.gtld-servers.net SERVFAIL good

answers none
: >"$TMP/none/all/idrak360.com.NS"
expect fail "no name servers found" "a zone with no name servers fails" check none

finish
