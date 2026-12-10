# Draft: nutrition write boundary — slices 1–2 (revisions + atomic edit)

**Draft and isolated testing only** (owner authorization 2026-12-08). The migration in
`supabase/pending/nutrition_food_logs_edit_revision.sql` is **not approved and not applied**; its
rollback is `..._recovery.sql`. It implements only the *Schema* paragraph of
`docs/nutrition-atomic-serving-edit-design.md`: a server-maintained per-row revision that every
insert sets to 1 and every update advances by one, ignoring client values. No RPC, no client
change, no nutrient-contract change.

Run (non-root, disposable, synthetic only; never production):

```
HARNESS=<#193 checkout>/benchmarks/nutrition-db APP=<this checkout> \
  PGBIN=/usr/lib/postgresql/17/bin bash benchmarks/nutrition-edit-revision/run.sh   # add --pg16 on 16
```

Checks: T1 backfill to 1 with every other value (incl. NULL fiber) unchanged · T2 no client EXECUTE ·
T3 insert ignores a client revision · T4 legacy, forged and no-op updates each advance by one ·
T5 cross-user and anon updates change nothing (RLS unchanged) · T6 bigint exhaustion rejected with
the row unchanged · T7 provenance, NULL and zero stored verbatim · R1 rollback removes only the
mechanism · C1 two concurrent sessions serialize (no lost increment) · C2 an update conditioned on a
stale revision changes nothing. The nutrition persistence/RLS suite (#186, with #193's explicit trigger
expectation) then runs on the migrated table and must pass completely, with
`food_logs.food_logs_set_edit_revision` named as the exact expected set of user triggers.

**Evidence so far:** PostgreSQL **16.15** locally (2026-12-09): all checks pass; nutrition suite 16/16 with the explicit
trigger expectation (15/16 without it — the negative control, which `run.sh` now fails in both Node reporter formats).
PostgreSQL 17.6 has **not** been run; it belongs in the separate reviewed workflow (fixtures #4) after owner approval.

**Still open (owner decisions in the design, not made here):** the trusted enforcement boundary for
legacy clients' unguarded direct writes (this slice does not stop them overwriting a newer edit),
shared `foods` conflict behaviour, quarantine enforcement location, v2 null semantics, and the
edit RPC itself.

## Slice 2 — `supabase/pending/nutrition_write_boundary_v1.sql` (owner directions 2026-12-09)

Pending, **not applied**. Adds `foods.edit_revision` and `public.nutrition_apply_log_edit_v1`,
the atomic, version-aware edit that only the trusted server route (service role) may call. Design:
`docs/nutrition-write-boundary-design.md`. Checks: B1 only service_role may execute · B2 saved
(absent key unchanged, explicit null = unknown, zero kept, reusable food created and linked) · B3
stale log revision → conflict, no write · B4 stale food revision → conflict, log and food unchanged ·
B5 unexpected existing definition → conflict · B6 foreign and missing logs → identical `not_found` ·
B7 23 invalid inputs → `invalid_input` with the exact field, never an exception · B8 `keep` link writes no definition;
a same-named USDA definition is never overwritten; provenance kept · B9 a failure after the reusable
write rolls back everything (B9c control commits) · R2 slice-2 rollback removes only slice 2 · C3
concurrent creation of one reusable food: first wins, second conflicts · C4 concurrent edits of one
log: first wins, second conflicts.

**Gate:** `run.sh` passes only with exactly 38 SQL checks (T, R, B, N, E, M, F, counted from server
`NOTICE:  PASS` lines), 6 concurrency checks (C0–C5), 7 end-to-end checks (I1–I7), and the persistence/RLS
suite at exactly 16/16 with 0 failed, read from Node's recorded exit status and counts (TAP or spec).

**Evidence (PostgreSQL 16.15, 2026-12-09, after both independent reviews):** 38 SQL + C0–C5 + I1–I7 pass; nutrition suite
16/16 with `food_logs.food_logs_set_edit_revision,foods.foods_set_edit_revision` as the exact
expected triggers.

**Provider definitions are protected (owner-approved 2026-12-09):** a reusable write aimed at a
provider definition's name returns `name_reserved` with no write (B8); a personal version is saved as
a separate manual food (B10). Logs carry `values_modified` (NULL = unknown history). Today's app
instead overwrites a same-named USDA definition's defaults; the boundary replaces that behaviour.

Independent review (2026-12-09): no blockers; findings and dispositions in `docs/nutrition-write-boundary-design.md`.
