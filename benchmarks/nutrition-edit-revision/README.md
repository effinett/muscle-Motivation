# Draft: `food_logs.edit_revision` (atomic serving edits, slice 1)

**Draft and isolated testing only** (owner authorization 2026-12-08). The migration in
`supabase/pending/nutrition_food_logs_edit_revision.sql` is **not approved and not applied**; its
rollback is `..._recovery.sql`. It implements only the *Schema* paragraph of
`docs/nutrition-atomic-serving-edit-design.md`: a server-maintained per-row revision that every
insert sets to 1 and every update advances by one, ignoring client values. No RPC, no client
change, no nutrient-contract change.

Run (non-root, disposable, synthetic only; never production):

```
HARNESS=<#186 checkout>/benchmarks/nutrition-db APP=<this checkout> \
  PGBIN=/usr/lib/postgresql/17/bin bash benchmarks/nutrition-edit-revision/run.sh   # add --pg16 on 16
```

Checks: T1 backfill to 1 with every other value (incl. NULL fiber) unchanged · T2 no client EXECUTE ·
T3 insert ignores a client revision · T4 legacy, forged and no-op updates each advance by one ·
T5 cross-user and anon updates change nothing (RLS unchanged) · T6 bigint exhaustion rejected with
the row unchanged · T7 provenance, NULL and zero stored verbatim · R1 rollback removes only the
mechanism · C1 two concurrent sessions serialize (no lost increment) · C2 an update conditioned on a
stale revision changes nothing. The #186 nutrition persistence/RLS suite then runs on the migrated
table; its only difference is T14's baseline assertion that no user trigger exists, which this
migration deliberately changes (T7 covers T14's provenance checks). If approved, update that
baseline assertion in the same change that applies the migration.

**Evidence so far:** PostgreSQL **16.15** locally (2026-12-09): all checks pass; suite 15/16 with the
one expected difference. PostgreSQL 17.6 has **not** been run; it belongs in the reviewed disposable
workflow after fixtures #2 is approved.

**Still open (owner decisions in the design, not made here):** the trusted enforcement boundary for
legacy clients' unguarded direct writes (this slice does not stop them overwriting a newer edit),
shared `foods` conflict behaviour, quarantine enforcement location, v2 null semantics, and the
edit RPC itself.
