# Adaptive Programs: reproducible disposable PostgreSQL validation

This is a test runbook for the **current draft** Phase 5 files, not permission to apply them elsewhere. Run only in a disposable Linux VM or container dedicated to this test, with no production credentials, customer data, production network connection, or shared PostgreSQL instance. The script drops and recreates a database named `p5test` and changes cluster-wide roles. Never run it against an existing developer, staging, or production cluster. Simulated publication in the test does not authorize real publication.

## Required inputs and current blocker

- A checkout of the exact #182 commit being evaluated (record `git rev-parse HEAD`), Node 24, Bash, standard GNU utilities including `sha256sum`, and PostgreSQL **17.6** server and client binaries (`initdb`, `pg_ctl`, `psql`, `createdb`, `dropdb`, `pg_dump`). PostgreSQL 17.6 matches the recorded production version; a different version is additional evidence, not a replacement, because `pg_get_expr` output is version-sensitive.
- A non-root OS user able to start its own server, create cluster roles and databases, and become `anon` and `authenticated` via `SET LOCAL ROLE`. The server must listen only on the local Unix socket, not TCP. The test schema installs an `auth.uid()` stub reading JWT claim settings, synthetic users, realistic role grants and the captured policies. This exercises PostgreSQL RLS semantics, not the full Supabase Auth or PostgREST stack.
- **An exact, authorized, customer-free copy of the 177-row `public.exercises` table and its schema** as the `d8` source database. The current runner copies this table from `d8`; it does not create it. The older `benchmarks/dry-run-catalog-release-2.sh` creates `d8` from `r2exact`, but that 170-row source replica was built outside the repository and is not a reproducible fixture in the checkout. The JS catalog snapshot is incomplete and is not an equivalent substitute. Obtain a verified offline fixture from the prior test environment, or separately approve and prepare a suitable sanitized reference fixture. Do **not** connect to production or substitute a 177-row count for proof of identity. Record the provenance and a full-row and schema fingerprint for the fixture. If unavailable, stop: this validation is blocked.
- All pending migrations and recoveries from the exact checkout, unmodified. Record their SHA-256 hashes and compare them with the current Phase 5 approval package; an old fingerprint or old success result does not validate a regenerated p5_4.

## Create a dedicated cluster

The existing test runner hardcodes `/tmp` and port `5433`. Use a new, dedicated VM/container whose `/tmp` and PostgreSQL processes are isolated. Do not redirect it to an external service with `PGHOST`, `PGHOSTADDR`, service files, or a connection URL. Before starting, make sure **no server or socket exists on `/tmp:5433`**; if occupied, stop rather than reuse or kill it. Use the PostgreSQL 17.6 binary directory in `PATH`. Execute as the same non-root OS user throughout:

```sh
unset PGHOST PGHOSTADDR PGPORT PGDATABASE PGUSER PGSERVICE PGSERVICEFILE PGOPTIONS PGPASSWORD
export PGTZ=UTC
export PGDATA="$(mktemp -d /tmp/mm-phase5-pg.XXXXXX)"
initdb -D "$PGDATA" --auth-local=trust --auth-host=reject
pg_ctl -D "$PGDATA" -o "-k /tmp -p 5433 -c listen_addresses=''" -l "$PGDATA/server.log" start
psql -X -h /tmp -p 5433 -d postgres -v ON_ERROR_STOP=1 -c 'SHOW server_version'
psql -X -h /tmp -p 5433 -d postgres -v ON_ERROR_STOP=1 -c 'SHOW data_directory'
```

Confirm the shown data directory is exactly `$PGDATA`, and the version is 17.6, **before creating or restoring any databases**. The local trust setting is acceptable only in this isolated VM/container; don't expose its socket to untrusted users. If any check fails, stop. `~/.psqlrc` can affect `psql`; use a clean OS account with no such file because the existing runner does not pass `-X`.

## Restore and verify the catalog fixture

Create database `d8` in the dedicated cluster and restore the verified, customer-free `public.exercises` schema and 177 rows supplied as a plain SQL file. This command assumes the fixture contains only the table, its dependencies and rows, and no database creation or ownership/grant changes; inspect and validate the fixture before executing it.

```sh
createdb -h /tmp -p 5433 d8
psql -X -h /tmp -p 5433 -d d8 -v ON_ERROR_STOP=1 -f /absolute/path/to/verified-exercises.sql
psql -X -h /tmp -p 5433 -d d8 -v ON_ERROR_STOP=1 -Atc 'select count(*) from public.exercises'
psql -X -h /tmp -p 5433 -d d8 -v ON_ERROR_STOP=1 -Atc "select md5(string_agg(row_to_json(e)::text, '|' order by e.id::text collate \"C\")) from public.exercises e"
pg_dump -h /tmp -p 5433 -d d8 -t public.exercises --schema-only --no-owner --no-acl | sha256sum
```

Require count 177 and compare **both** fingerprints with the independently supplied manifest; use UTC for both manifest creation and verification. The prior 170-row base fingerprint from the release-2 dry-run is not the 177-row fingerprint. A count alone cannot establish equivalence. If the manifest is absent or mismatched, stop and record the blocker.

## Run and preserve evidence

From the #182 checkout, with no production connection variables or credentials:

```sh
git rev-parse HEAD
node --version
(cd supabase/pending && sha256sum phase_439h_p5_*.sql)
node --test phase5-storage.test.js
bash benchmarks/test-phase5-access.sh 2>&1 | tee /tmp/mm-phase5-access.log
```

Because a pipeline normally reports `tee`'s exit status, run with `set -o pipefail` first, or capture the test's exit status separately. Require **both** a zero script exit and `ALL CHECKS PASSED`, no `FAIL` lines, and matching current file hashes. The script covers fresh apply and replay; private and simulated-published reads by role; denied access and writes; policy/grant drift; recovery ordering and replay; and rollback on refusal. It uses synthetic people. Archive the commit, PostgreSQL version, hashes, fixture manifest, command exit codes and log with the handoff; never archive credentials or customer information. An earlier 94/94 report is historical and cannot certify the current payload.

The JavaScript test confirms the generated SQL matches the checked-in builder and exercises serialized plans; this SQL harness tests the mocked storage boundary. Neither proves end-to-end Phase 6 client integration, real Supabase Auth/PostgREST behavior, nor current production-policy equivalence. Recheck schema, policies and grants read-only immediately before any separately approved production action. Perform the actual Phase 6 integration validation when its roadmap gate is reached.

After capturing evidence, stop the **dedicated** cluster with `pg_ctl -D "$PGDATA" stop`. Dispose of the dedicated VM/container under its normal lifecycle; don't run cleanup commands against shared infrastructure. No test result grants approval for migration, publication, activation, deployment or merge.
