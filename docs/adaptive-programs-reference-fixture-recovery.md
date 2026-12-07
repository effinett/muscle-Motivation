# Phase 5 reference fixture: recovery and proposed export

Status: **blocked; no source export or production access authorized or performed**. This procedure is prepared for a separate decision. The Phase 5 RLS runner must run only in the dedicated disposable cluster described in `adaptive-programs-phase5-disposable-validation.md`.

## Recovery investigation

The local checkout and `/private/tmp` search found no complete SQL dump or manifest for `d8` or its 170-row ancestor `r2exact`. The checked-in exercise fixtures are projections, not the original table and schema. Local Claude project logs did not contain the searched database names or catalog fingerprint. This establishes only that these searched locations do not contain an identified fixture; it does not prove that every previous environment or backup is inaccessible. The release-2 record reports 177 IDs and an abbreviated full-row digest, but neither the complete database nor an independently reproducible complete manifest is present here. The reported 94/94 is historical, not evidence for the latest p5_4.

If the previous Claude session or a saved artifact still exists, first inspect it **read-only** for the `d8` database, exports, backups and full manifest. Do not start or connect to any unknown or shared database. Inspect connection host, socket, port, cluster data directory, owner and contents before connecting. If the VM was reclaimed, Anthropic documents that a reopened session receives a fresh VM; see [Claude cloud sessions and environment expiry](https://code.claude.com/docs/en/claude-code-on-the-web). A recovered file still needs provenance, customer-data inspection, complete schema and fingerprint validation. Do not presume a 177-row count establishes authenticity.

Claude Code Cloud is a plausible host, not a verified available PostgreSQL instance. Anthropic documents isolated cloud VMs, but this investigation could not inspect the prior session or verify its installed PostgreSQL server, 17.6 binaries, cluster privileges, network settings or account limits. In the chosen cloud session, check `command -v` and `--version` for `initdb`, `pg_ctl`, `psql`, `createdb`, `dropdb`, `pg_dump`; check Node 24, Bash and `sha256sum`; verify a dedicated non-root user can create a new socket-only cluster and roles. Do not install packages without separate approval. A session with missing prerequisites is not validated merely because it is Claude Cloud.

## Proposed narrowly scoped reference export — approval required

Request explicit approval for a one-time **read-only export of `public.exercises` schema and rows** from a specifically identified reference database, only after confirming that all its columns contain shared exercise catalog data and no customer-specific data. Approval must name the source and destination. No write, DDL, migration, publication, activation, deployment or export of another table is included. Prefer an already authorized offline reference replica. If the source changed since the original release-2 fixture, document the differences and obtain acceptance of it as a new reference; do not claim byte identity with the unavailable historical `d8`.

1. An authorized operator verifies the source identity out of band and chooses an empty private output directory. Use a minimally privileged read-only account, TLS as appropriate, no password in command arguments or logs, and no general database dump. Verify `transaction_read_only` is on, the source is the approved database, and the `public.exercises` column inventory, foreign key dependencies, policies, grants, functions, generated expressions, extensions and comments for any non-catalog or sensitive material. Stop on ambiguity. The output is limited to `public.exercises`; inspect for references to other objects before any restore. Never dump user tables or credentials.
2. Preserve a consistent snapshot: start an interactive `psql -X -v ON_ERROR_STOP=1` connection to the approved source, execute `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL TIME ZONE 'UTC'; SELECT pg_export_snapshot();`, and leave that transaction open. On separate commands using the same source, supply its returned opaque snapshot ID to `pg_dump --snapshot=... --table=public.exercises --no-owner --no-acl --file=...`; use a matching PostgreSQL 17.6 client. In another transaction, run `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET TRANSACTION SNAPSHOT '…'; SET LOCAL TIME ZONE 'UTC';` **before any query**, then run the manifest queries below. Close the exporter only after all dump and manifest reads complete. Do not print the connection string or authentication material. Inspect the dump's statements and dependencies before restoring to the isolated cluster.

   With the approved source connection supplied privately through libpq and the exported ID placed in `SNAPSHOT_ID`, the two dump commands are:

   ```sh
   pg_dump --snapshot="$SNAPSHOT_ID" --table=public.exercises --no-owner --no-acl --file=exercises.sql
   pg_dump --snapshot="$SNAPSHOT_ID" --table=public.exercises --schema-only --no-owner --no-acl --file=exercises-schema.sql
   sha256sum exercises.sql exercises-schema.sql
   ```

   Both commands must complete while the exporter transaction remains open. Run them from the private output directory and check each exit status before accepting any file.
3. Manifest queries in the imported snapshot (ordered `C`, UTC):

```sql
SELECT version();
SELECT current_setting('server_version_num'), current_setting('TimeZone');
SELECT count(*) AS row_count, count(*) FILTER (WHERE equipment='Bodyweight') AS bodyweight_equipment_count,
       count(*) FILTER (WHERE is_bodyweight) AS bodyweight_flag_count,
       md5(string_agg(id::text, ',' ORDER BY id::text COLLATE "C")) AS ids_md5
FROM public.exercises;
SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C")) AS rows_md5
FROM public.exercises e;
SELECT ordinal_position, column_name, data_type, udt_schema, udt_name,
       is_nullable, column_default, is_generated, generation_expression
FROM information_schema.columns WHERE table_schema='public' AND table_name='exercises'
ORDER BY ordinal_position;
```

The historical release-2 ID digest is `5b195d9cc61eb986463bacab928227c8`; the ID expression above matches `benchmarks/dry-run-catalog-release-2.sh`; its reported count of 59 refers to `equipment='Bodyweight'`, not necessarily the separate flag. Record the full 177-row digest without abbreviating. Include server/client version, UTC setting, catalog source identity (non-secret), capture time, approver, reference release/commit, ordered column inventory, output filename and SHA-256, exact digest SQL, full-row MD5, ID MD5, counts, catalog schema-only `pg_dump --schema-only --no-owner --no-acl` artifact and SHA-256, and explicit dependency/customer-data inspection. A checksum proves artifact integrity, not provenance; an independently delivered signed/reviewed manifest is needed for verification.
4. Transfer only the approved catalog-only artifacts through an approved private channel. Restore into a **new dedicated** 17.6 cluster with no production credentials or network connectivity, using the existing runbook. Recompute counts and the full-row fingerprint using the same session settings. Compare schema contents and schema fingerprint with the independent manifest. `pg_dump` output may include version-specific or randomized wrapper lines; if byte hashes differ, do not silently normalize away a difference. Capture the differences and establish a documented canonical schema comparison before acceptance. Stop on any mismatch or missing dependency. Archive sanitized evidence and the exact commit and migration hashes. No output or successful result authorizes any production action.
