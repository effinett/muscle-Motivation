#!/usr/bin/env bash
# Build the Phase 5 reference database `d8` on the runner's isolated /tmp:5433 cluster
# from the connector-generated catalog fixture (owner-approved 2026-12-07). Test-only.
#
#   FIXTURE=/private/path/phase5-exercises bash benchmarks/phase5-catalog/build-d8.sh
#
# The fixture directory holds exercises-schema.sql, exercises-rows.json and manifest.json.
# It is private and is never committed. Every step is fatal: artifact hashes must equal the
# manifest, `d8` must not already exist, and the restored catalog must pass postrestore.sql
# (row/ID fingerprints, schema, constraints, indexes, RLS, policy, trigger, grants, behaviour).
set -euo pipefail
export PGTZ=UTC
HERE="$(cd "$(dirname "$0")" && pwd)"
FIXTURE="${FIXTURE:?set FIXTURE to the private fixture directory}"
P="psql -X -h /tmp -p 5433 -v ON_ERROR_STOP=1 -Atq"
[ "$(id -u)" != 0 ] || { echo "run as a non-root user"; exit 2; }

echo "== artifact hashes"
for f in exercises-schema.sql exercises-rows.json; do
  want=$(node -e "process.stdout.write(require('$FIXTURE/manifest.json').artifacts['$f'].sha256)")
  got=$(sha256sum "$FIXTURE/$f" | cut -d' ' -f1)
  [ "$got" = "$want" ] || { echo "FAIL  $f sha256 $got != manifest $want"; exit 1; }
  echo "PASS  $f $got"
done

echo "== server"
$P -d postgres -c "select version()"
[ "$($P -d postgres -c "select count(*) from pg_database where datname='d8'")" = 0 ] || { echo "FAIL  d8 already exists; refusing to reuse"; exit 1; }
$P -d postgres -c "create database d8"
$P -d d8 -f "$HERE/prerestore.sql" >/dev/null
$P -d d8 -f "$FIXTURE/exercises-schema.sql" >/dev/null
# Rows: the manifest's JSON array of row_to_json(e) objects, loaded as one statement.
$P -d d8 <<SQL >/dev/null
\\set rows \`cat '$FIXTURE/exercises-rows.json'\`
insert into public.exercises select * from json_populate_recordset(null::public.exercises, :'rows'::json);
SQL
echo "== reference checks on d8"
$P -d d8 -f "$HERE/postrestore.sql" 2>&1 | sed -n 's/^.*\(NOTICE\|ERROR\):  /\1 /p;/PASSED/p'
echo "d8 ready"
