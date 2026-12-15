# Disposable-Postgres check for security_legacy_account_review.sql, security_legacy_reverify.sql and its recovery.
# Synthetic fixture only (supabase/pending/security_check/fixture.sql) — never point it at a real project.
# Usage (non-root, local cluster on a private socket): bash run.sh <repo-root>  — edit P below for your socket/port.
set -eo pipefail
P="${PSQL:-psql -X -q -v ON_ERROR_STOP=1 -h /home/pgval/secdb/sock -p 5440 -U pg -d postgres}"
REPO=$1; PEND=$REPO/supabase/pending
cut() { sed "s/timestamptz '2099-01-01 00:00:00+00'/now() - interval '7 days'/" "$1"; }
scope() { cut "$1" | sed "s/'inactive';   /'$2';   /"; }
ok=0; bad=0; t() { if [ "$2" = "$3" ]; then echo "PASS $1"; ok=$((ok+1)); else echo "FAIL $1: got [$2] want [$3]"; bad=$((bad+1)); fi; }

$P -f "$(dirname "$0")/fixture.sql"
R=$(cut $PEND/security_legacy_account_review.sql | $P -At | tr '\n' ' ')
t "review counts (email_only inactive linked_after linked_since_cutover)" "$R" "4 2 1 0 "
t "review selects no identifying column" "$(grep -iE 'select +(u\.)?(id|email)|raw_user_meta' $PEND/security_legacy_account_review.sql | wc -l)" "0"

# Inactive scope selects u1 alone. Each user has one session and two refresh tokens.
run_scope() { scope "$PEND/security_legacy_reverify.sql" "$1" | $P 2>&1; }
result=$(run_scope inactive)
t "one affected account" "$(echo "$result" | grep -c 'reverify: 1 account')" "1"
t "only u1 loses its password" "$($P -Atc "select string_agg(right(id::text,1), ',') from auth.users where encrypted_password is null")" "1"
t "existing confirmation retained" "$($P -Atc 'select count(*) from auth.users where email_confirmed_at is null')" "0"
t "sessions and legacy refresh tokens retired" "$($P -Atc "select (select count(*) from auth.sessions)||'/'||(select count(*) from auth.refresh_tokens)")" "6/12"
t "anon/authenticated cannot use the ledger" "$($P -Atc "select has_schema_privilege('authenticated','security_ops','USAGE')::text || has_schema_privilege('anon','security_ops','USAGE')::text")" "falsefalse"
t "purchases/profiles/identities untouched" "$($P -Atc "select (select count(*) from public.purchases)||'/'||(select count(*) from auth.identities)||'/'||(select count(*) from public.profiles)")" "1/8/2"

# Simulate mailbox recovery and a new session, then retry and broaden scope.
$P -c "update auth.users set encrypted_password = 'fixture-new' where id in (select user_id from security_ops.reverify_2026_12);
       insert into auth.sessions select user_id, user_id from security_ops.reverify_2026_12;
       insert into auth.refresh_tokens select user_id::text, user_id from security_ops.reverify_2026_12;"
result=$(run_scope inactive)
t "retry affects zero" "$(echo "$result" | grep -c 'reverify: 0 account')" "1"
result=$(run_scope all)
t "expanded scope adds two" "$(echo "$result" | grep -c 'reverify: 2 account')" "1"
t "recovered user retains password and new refreshable session" "$($P -Atc "select count(*) from auth.users u join auth.sessions s on s.user_id=u.id join auth.refresh_tokens t on t.session_id=s.id where u.encrypted_password='fixture-new'")" "1"
t "recovery status is counts only" "$($P -At -f "$PEND/security_legacy_reverify_recovery.sql")" "3|2"

# guards
out=$($P -f $PEND/security_legacy_reverify.sql 2>&1 || true)
t "refuses to run with the placeholder cutover" "$(echo "$out" | grep -c 'set v_cutover')" "1"
out=$(cut $PEND/security_legacy_reverify.sql | sed "s/'inactive';   /'everything';   /" | $P 2>&1 || true)
t "refuses an unknown scope" "$(echo "$out" | grep -c 'v_scope must be')" "1"
echo "SQL: $ok passed, $bad failed"; [ $bad = 0 ]
