#!/usr/bin/env bash
# Fidelity check for the p5_1–p5_3 section appended to supabase/schema/current-schema.sql
# (owner round 4 WP9). Disposable, socket-only PostgreSQL; synthetic; no production access.
#   A = the whole snapshot.
#   B = the snapshot cut before the p5 section, then the three APPLIED migration files, byte for byte.
# Supabase stand-ins: roles, auth.users/uid/role, and the platform's default table privileges
# (anon, authenticated, service_role get ALL on new public tables). Then the two catalogs are compared
# for every object the section claims. PG16 has no MAINTAIN privilege, so it is stripped from A and B alike.
#   sudo bash benchmarks/test-schema-snapshot-p5.sh      (runs postgres via runuser)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
WORK="$(mktemp -d)"; chmod 755 "$WORK"; chown postgres "$WORK"
SNAP="$ROOT/supabase/schema/current-schema.sql"
MARK='-- ── Adaptive Programs phase 5 storage'
grep -q -- "$MARK" "$SNAP" || { echo "FAIL  section marker missing"; exit 1; }
sed 's/\bMAINTAIN, //g' "$SNAP" > "$WORK/a.sql"
awk -v m="$MARK" 'index($0, m) == 1 { exit } { print }' "$SNAP" | sed 's/\bMAINTAIN, //g' > "$WORK/b.sql"
for f in 20261210192956_phase_439h_p5_1_program_routine_variants 20261210193146_phase_439h_p5_2_profiles_equipment 20261210193455_phase_439h_p5_3_routine_read_policy; do
  cat "$ROOT/supabase/migrations/$f.sql" >> "$WORK/b.sql"; printf '\n' >> "$WORK/b.sql"
done
chown postgres "$WORK"/*.sql
R() { runuser -u postgres -- "$@"; }
R "$PGBIN/initdb" -D "$WORK/data" -A trust -E UTF8 --no-locale >/dev/null
R "$PGBIN/pg_ctl" -D "$WORK/data" -o "-c listen_addresses='' -c unix_socket_directories=$WORK -p 5439" -l "$WORK/log" -w start >/dev/null
trap 'R "$PGBIN/pg_ctl" -D "$WORK/data" -m fast stop >/dev/null; rm -rf "$WORK"' EXIT
P() { R "$PGBIN/psql" -X -q -v ON_ERROR_STOP=1 -h "$WORK" -p 5439 "$@"; }
P -d postgres -c "CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;"
STANDIN="CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$ SELECT nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub','')::uuid \$\$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS \$\$ SELECT current_setting('request.jwt.claims', true)::jsonb->>'role' \$\$;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;"
for db in a b; do
  P -d postgres -c "CREATE DATABASE snap_$db"
  P -d "snap_$db" -c "$STANDIN"
  if ! P -d "snap_$db" -f "$WORK/$db.sql" > "$WORK/$db.out" 2>&1; then echo "FAIL  load $db"; tail -5 "$WORK/$db.out"; exit 1; fi
done
FP="SELECT k||'|'||regexp_replace(v, '\s+', ' ', 'g') FROM (SELECT 'col' AS k, string_agg(attname||':'||format_type(atttypid,atttypmod)||':'||attnotnull||':'||coalesce(pg_get_expr(d.adbin,d.adrelid),''), '|' ORDER BY attnum)
   FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE attrelid='public.program_routine_variants'::regclass AND attnum>0 AND NOT attisdropped
 UNION ALL SELECT 'con', string_agg(conname||':'||pg_get_constraintdef(oid), '|' ORDER BY conname) FROM pg_constraint WHERE conrelid='public.program_routine_variants'::regclass
 UNION ALL SELECT 'idx', string_agg(pg_get_indexdef(indexrelid), '|' ORDER BY indexrelid::regclass::text) FROM pg_index WHERE indrelid='public.program_routine_variants'::regclass
 UNION ALL SELECT 'trg', string_agg(pg_get_triggerdef(oid), '|' ORDER BY tgname) FROM pg_trigger WHERE tgrelid='public.program_routine_variants'::regclass AND NOT tgisinternal
 UNION ALL SELECT 'rls', string_agg(relname||':'||relrowsecurity||':'||relforcerowsecurity, '|' ORDER BY relname) FROM pg_class WHERE oid IN ('public.program_routine_variants'::regclass,'public.profiles'::regclass,'public.workout_templates'::regclass,'public.program_routines'::regclass)
 UNION ALL SELECT 'acl', (SELECT string_agg(x::text, ',' ORDER BY x::text) FROM unnest(relacl) x) FROM pg_class WHERE oid='public.program_routine_variants'::regclass
 UNION ALL SELECT 'pol', string_agg(c.relname||'.'||polname||':'||polcmd::text||':'||polpermissive||':'||polroles::regrole[]::text||':'||coalesce(pg_get_expr(polqual,polrelid),'')||':'||coalesce(pg_get_expr(polwithcheck,polrelid),''), '|' ORDER BY c.relname, polname)
   FROM pg_policy JOIN pg_class c ON c.oid=polrelid WHERE c.relname IN ('program_routine_variants','workout_templates','program_routines')
 UNION ALL SELECT 'nsp', nspname||':'||coalesce(array_to_string(nspacl, ','), '') FROM pg_namespace WHERE nspname='mm_private'
 UNION ALL SELECT 'fn', pg_get_functiondef(p.oid)||':'||prosecdef||':'||provolatile::text||':'||coalesce(array_to_string(proacl, ','), '') FROM pg_proc p WHERE oid='mm_private.platform_routine_published(uuid)'::regprocedure
 UNION ALL SELECT 'eq', format_type(atttypid,atttypmod)||':'||attnotnull||':'||coalesce(col_description(attrelid,attnum),'') FROM pg_attribute WHERE attrelid='public.profiles'::regclass AND attname='equipment') q(k, v) ORDER BY k"
P -d snap_a -At -c "$FP" > "$WORK/a.fp"
P -d snap_b -At -c "$FP" > "$WORK/b.fp"
fails=0
while IFS= read -r kind; do
  if diff <(grep "^$kind|" "$WORK/a.fp") <(grep "^$kind|" "$WORK/b.fp") >/dev/null; then echo "PASS  $kind identical"; else echo "FAIL  $kind differs"; diff <(grep "^$kind|" "$WORK/a.fp") <(grep "^$kind|" "$WORK/b.fp") | head -6 || true; fails=$((fails+1)); fi
done < <(cut -d'|' -f1 "$WORK/b.fp" | sort -u)
[ "$(wc -l < "$WORK/b.fp")" -ge 10 ] || { echo "FAIL  fingerprint incomplete"; fails=$((fails+1)); }
# The observed ACLs from MM1 (Supabase default privileges reproduced above).
ACL=$(P -d snap_a -At -c "SELECT (SELECT string_agg(x::text, ',' ORDER BY x::text) FROM unnest(relacl) x) FROM pg_class WHERE oid='public.program_routine_variants'::regclass")
case "$ACL" in *anon*) echo "FAIL  anon has table privileges: $ACL"; fails=$((fails+1));; *) echo "PASS  no anon/PUBLIC table privileges ($ACL)";; esac
FACL=$(P -d snap_a -At -c "SELECT array_to_string(proacl, ',') FROM pg_proc WHERE oid='mm_private.platform_routine_published(uuid)'::regprocedure")
[ "$FACL" = "postgres=X/postgres,authenticated=X/postgres" ] && echo "PASS  helper ACL = MM1 ($FACL)" || { echo "FAIL  helper ACL $FACL"; fails=$((fails+1)); }
NACL=$(P -d snap_a -At -c "SELECT array_to_string(nspacl, ',') FROM pg_namespace WHERE nspname='mm_private'")
[ "$NACL" = "postgres=UC/postgres,authenticated=U/postgres" ] && echo "PASS  mm_private ACL = MM1 ($NACL)" || { echo "FAIL  mm_private ACL $NACL"; fails=$((fails+1)); }
# Pending objects are absent from the snapshot rebuild.
ABS=$(P -d snap_a -At -c "SELECT count(*) FROM pg_attribute WHERE attrelid='public.workouts'::regclass AND attname IN ('prescription','start_key')
  UNION ALL SELECT count(*) FROM pg_attribute WHERE attrelid='public.profiles'::regclass AND attname='movement_abilities'
  UNION ALL SELECT count(*) FROM pg_proc WHERE proname IN ('start_workout','workout_start_key_guard','workout_prescription_valid','workout_prescription_immutable')" | tr '\n' ' ')
[ "$ABS" = "0 0 0 " ] && echo "PASS  no pending object in the rebuild" || { echo "FAIL  pending objects present: $ABS"; fails=$((fails+1)); }
[ "$fails" = 0 ] && echo "ALL PASS" || { echo "$fails FAILED"; exit 1; }
