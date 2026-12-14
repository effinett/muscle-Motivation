# Disposable-Postgres check for security_legacy_account_review.sql, security_legacy_reverify.sql and its recovery.
# Synthetic fixture only (supabase/pending/security_check/fixture.sql) — never point it at a real project.
# Usage (non-root, local cluster on a private socket): bash run.sh <repo-root>  — edit P below for your socket/port.
set -e
P="${PSQL:-psql -X -q -v ON_ERROR_STOP=1 -h /home/pgval/secdb/sock -p 5440 -U pg -d postgres}"
REPO=$1; PEND=$REPO/supabase/pending
cut() { sed "s/timestamptz '2099-01-01 00:00:00+00'/now() - interval '7 days'/" "$1"; }
scope() { cut "$1" | sed "s/'inactive';   /'$2';   /"; }
unconfirmed() { $P -Atc "select string_agg(right(id::text,1), ',' order by id) from auth.users where email_confirmed_at is null"; }
ok=0; bad=0; t() { if [ "$2" = "$3" ]; then echo "PASS $1"; ok=$((ok+1)); else echo "FAIL $1: got [$2] want [$3]"; bad=$((bad+1)); fi; }

$P -f "$(dirname "$0")/fixture.sql"
R=$(cut $PEND/security_legacy_account_review.sql | $P -At | tr '\n' ' ')
t "review counts (email_only inactive linked_after linked_since_cutover)" "$R" "4 2 1 0 "
t "review selects no identifying column" "$(grep -iE 'select +(u\.)?(id|email)|raw_user_meta' $PEND/security_legacy_account_review.sql | wc -l)" "0"

# inactive scope: only u1 (u5 after cutover, u2 purchase, u6 onboarded, u3/u4 google, u7 sso)
scope $PEND/security_legacy_reverify.sql inactive | $P 2>&1 | grep -o 'reverify: .*' || true
t "inactive scope unconfirms only the planted-shape legacy account" "$(unconfirmed)" "1"
scope $PEND/security_legacy_reverify.sql inactive | $P 2>&1 >/dev/null
t "re-running is idempotent" "$(unconfirmed)" "1"
t "snapshot holds the original timestamp" "$($P -Atc "select count(*) from security_ops.reverify_2026_12 where email_confirmed_at is not null")" "1"
t "anon/authenticated cannot use the snapshot schema" "$($P -Atc "select has_schema_privilege('authenticated','security_ops','USAGE')::text || has_schema_privilege('anon','security_ops','USAGE')::text")" "falsefalse"
t "purchases/profiles/identities untouched" "$($P -Atc "select (select count(*) from public.purchases)||'/'||(select count(*) from auth.identities)||'/'||(select count(*) from public.profiles)")" "1/8/2"

$P -f $PEND/security_legacy_reverify_recovery.sql 2>&1 | grep -o 'recovery: .*' || true
t "recovery restores every snapshotted account" "$(unconfirmed)" ""

# all scope
$P -c "drop schema security_ops cascade"
scope $PEND/security_legacy_reverify.sql all | $P 2>&1 >/dev/null
t "all scope covers every legacy email-only non-SSO account" "$(unconfirmed)" "1,2,6"
# an account that re-confirmed keeps its new timestamp through recovery
$P -c "update auth.users set email_confirmed_at = now() where id='00000000-0000-0000-0000-000000000002'"
$P -f $PEND/security_legacy_reverify_recovery.sql >/dev/null 2>&1
t "recovery leaves a re-confirmed account's new timestamp" "$($P -Atc "select (email_confirmed_at > now()-interval '1 minute')::text from auth.users where id='00000000-0000-0000-0000-000000000002'")" "true"
t "recovery restored the others" "$(unconfirmed)" ""

# guards
out=$($P -f $PEND/security_legacy_reverify.sql 2>&1 || true)
t "refuses to run with the placeholder cutover" "$(echo "$out" | grep -c 'set v_cutover')" "1"
out=$(cut $PEND/security_legacy_reverify.sql | sed "s/'inactive';   /'everything';   /" | $P 2>&1 || true)
t "refuses an unknown scope" "$(echo "$out" | grep -c 'v_scope must be')" "1"
echo "SQL: $ok passed, $bad failed"; [ $bad = 0 ]
