# Nutrition write boundary: architecture and compatibility rollout

**Draft implementation and isolated testing only.** Owner directions approved 2026-12-09 (below).
No production migration, merge, deployment, activation, permission change or spending is authorized.
Builds on `docs/nutrition-atomic-serving-edit-design.md` (#189). Separate from the Adaptive
Programs critical path.

## Owner decisions (2026-12-09)

1. **Legacy clients:** conflict-safe edits are enforced at a trusted server boundary. Outdated
   clients must refresh before using protected edit operations; unsaved input is preserved where
   practical. No conflict-safety claim while unguarded legacy writes can bypass the boundary.
2. **Shared reusable foods:** existing manual, USDA and community identity rules are preserved.
   Conflicts are version-aware: the first successful transaction wins; later conflicting edits fail
   with no partial write and offer reload/review. Current reusable-food behavior is kept where safe.
3. **Quarantine:** the reviewed food-integrity policy is enforced at the trusted server write
   boundary; client checks stay for immediate feedback. One shared, versioned rule set. Historical
   records and legitimate manual entry are preserved.
4. **Unknown nutrients:** the separately versioned v2 nullable fiber/sugar contract is approved.
   Known zero stays zero; unknown stays null; omission in a patch means unchanged — across
   providers, scaling, storage, AI, favorites, recents and saved meals. Known totals show a subtle
   incomplete-data indicator; all-unknown totals show as unavailable. Historical zeros are never
   reinterpreted without reliable provenance.
5. **Atomicity:** if an applicable reusable-food write fails, the entire edit rolls back, the
   unsaved form is preserved, and the member gets an actionable retry or conflict message.

6. **Provider definitions are protected (2026-12-09).** Original provider-sourced food
   definitions (USDA, Open Food Facts, future providers) are never changed by personal log edits.
   Members may modify their own logs and save customized versions as **separate manual foods**;
   existing manual foods keep version-aware editing. Search, favorites, recents, saved meals and
   AI Quick Log must distinguish original provider nutrition from personally modified values.

## Architecture

```
browser (new client) ──Bearer JWT──▶ /api/nutrition-write  (Vercel, Node)
                                     • verify user from token (same getUserFromToken pattern)
                                     • closed, versioned request schema; reject unknown keys
                                     • food-quarantine.js  (same module the client runs; rules versioned)
                                     • food-core.js scaling (same shared math the client displays)
                                     │  service role
                                     ▼
                        public.nutrition_apply_log_edit_v1(...)   SECURITY INVOKER, service_role only
                        • lock log row (owner-checked), compare log revision
                        • lock/insert reusable food, compare food revision
                        • write; any conflict or error ⇒ nothing written
```

**Why the rules live in Node, not SQL.** Quarantine identity matching (`nqEntry`) and serving math
(`nuScaleMacros`, `nuRescaleServingTotals`) already exist as pure shared JS. Running the same
modules at the boundary gives one implementation for client feedback and server enforcement.
Rules gain an explicit version (`NQ_RULES_VERSION`) that the route reports, so a client running
older rules is detectable. SQL does not re-derive nutrition values.

**Why the route computes from a read, then the database re-checks.** The route reads the current
row and revision, computes rescaled totals with the shared math, and sends the expected revision.
The function locks the row and rejects any revision change, so values computed from a stale read
can never be written (time-of-check/time-of-use is closed by the revision, not by the read).

**Reusable foods.** Manual identity stays `(user_id, name)` (plain unique index); USDA stays
`(user_id, source='usda', usda_fdc_id)` (partial unique index — resolved by select-under-lock, never
as an `ON CONFLICT` target); community (OFF) foods never get a name-only definition; quarantined
and community history keep their existing `food_id` (the #185 rule). `foods` gains its own
server-maintained `edit_revision`. The client captures the target food's revision (or its absence)
with the form; on save, a different revision, an unexpected row, or a concurrent insert of the same
identity is a `food_conflict`. First committed transaction wins.

**Provider vs personal values.** `food_logs.values_modified` records, per log, whether its values
are the provider's as picked (`false`) or personally modified (`true`); `NULL` means unknown and is
what every existing row keeps — history is never reinterpreted. The route sets it with the shared
core (form per-serving values compared with the provider values carried in the log's source); the
database only stores it. A reusable write aimed at a name owned by a provider definition returns
`name_reserved` and writes nothing; the client offers "save as your own food" under a different
name, which creates or version-aware-updates a separate manual food and links the log to it while
the log keeps its provider provenance (`source`, IDs, raw payload) and `values_modified = true`.

Surface rules (implemented in later slices, each with tests):

| Surface | Provider values | Personally modified values |
|---|---|---|
| Search / "Your foods" | provider definition with its source mark (USDA, or "Unverified" for OFF) | the member's manual food, labelled as their own version, never with a provider mark |
| Recents | a recent from an unmodified log reuses the provider identity | a recent from a modified log re-logs the member's values, labelled "your version"; no provider mark |
| Favorites / saved meals | snapshot keeps provider identity and `values_modified: false` | snapshot keeps provider provenance for reference plus `values_modified: true`; replay uses the member's values and labels them |
| AI Quick Log | resolves only to provider data (unchanged rule); never silently substitutes a personal version | may offer the member's own food only as an explicitly labelled choice |
| Unknown history (`NULL`) | shown as today; no new provider claim is added | — |

**Results** (closed set): `saved` (new log and food revisions as decimal strings), `conflict`
(`log` or `food`), `not_found` (missing, deleted or another user's row — indistinguishable),
`invalid_input`, `name_reserved`, and a generic retryable error. The client keeps the form open on every
non-`saved` result; `conflict` offers reload/review, retryable errors offer retry. A retry after a
lost response with the old revision returns `conflict`, never a double apply.

## Compatibility rollout (legacy clients)

| Phase | Change | Conflict-safety claim |
|---|---|---|
| R0 (drafts) | Pending migrations, boundary function, route and client behind a flag | None |
| R1 | Apply revisions + boundary function; deploy route and new client, flag on for the test account only | None — legacy direct writes still allowed |
| R2 | Flag on for everyone; PWA update prompt drives refresh; measure remaining legacy writes | None |
| R3 | Apply **enforcement**: direct `INSERT`/`UPDATE` on `food_logs` and `foods` by `anon`/`authenticated` raise *"This version of the app is out of date. Refresh to save food changes."* Boundary writes (definer/service role) pass | **Yes, for `food_logs` and `foods` writes only** |

Enforcement is a trigger checking `current_user` (not a session setting a client could forge): under
the definer function `current_user` is the owner; a PostgREST write runs as `authenticated`. Deletes
stay direct (no integrity or lost-update risk for this scope). R3 requires the **insert** path to
use the boundary too, so it cannot ship before that slice. Favorites and saved meals are outside
this boundary until migrated; their quarantine stays client-side and must be described that way.

**Rollback:** remove enforcement first (legacy writes resume), then disable the flag, then the
function/route. Revision columns can stay (harmless) or be dropped by their recovery scripts.
Disabling a flag does not undo data. No rollback rewrites nutrition values.

## Independent review (2026-12-09) and dispositions

A separate reviewer examined slices 1–2 at `b537957` and ran its own attacks: **no blockers**; every
write is scoped to `p_user_id`, `search_path` is empty, only `service_role` can execute, and every
conflict/not-found/invalid path returns before writing. Findings and dispositions:

1. *Important — no size/precision bounds.* Fixed: proposed generous bounds enforced in SQL
   (`nutrition_number_ok`: 0..1,000,000, ≤ 6 decimals; servings ≤ 10,000; name 1–200 chars with a
   visible character; date 2000-01-01..today+366; request ≤ 4 KB) and mirrored in
   `nutrition-write-core.js` for immediate feedback. Product may tighten them.
2. *19-digit food revision raised instead of `invalid_input`.* Fixed (range-checked).
3. *Spurious conflicts against provider rows.* Resolved by `name_reserved` before any comparison.
4. *Deleting a reusable food advances linked logs' revisions* (FK `SET NULL` is an update). Kept and
   documented: the link the editor saw has changed, so a conflict is correct.
5. *Possible deadlock with direct food deletes.* No partial write is possible; the route maps
   `40P01`/`40001` to the retryable error.
6. *Rollback order.* Slice-1 recovery now refuses while slice 2 is applied (test R3).
7. *Servings change without known supplemental totals.* The database now rejects it
   (`field: supplemental`); renaming a provider/community/quarantined log keeps its link (`keep`).
8. *Test gaps.* B7 asserts the exact field for 23 invalid inputs; B11 proves another member's
   same-named food is ignored; overflow, precision, whitespace and JSON-null cases added.
9. *Definer trusted only its ACL.* The function is now `SECURITY INVOKER` (service_role already has
   the needed privileges), so a mistaken grant to client roles would still be bound by RLS. At R3,
   also revoke client `TRUNCATE`/`TRIGGER` on `food_logs` and `foods` (row triggers do not fire on
   `TRUNCATE`); that is a permission change requiring its own approval.

## v2 nutrients (decision 4)

Implemented in later slices through the shared core (#191's inactive null-aware scaling is the
start): provider adapters keep null for unreported fiber/sugar, saves and snapshots keep JSON/SQL
null, totals mark partial data. The boundary function stores exactly what the route sends: a
present key with `null` stores NULL, an absent key leaves the column unchanged. Old clients keep
v1 zero-coercion until R3 forces a refresh; their historical zeros are not reinterpreted.

## Release package status (2026-12-09) — everything inactive

| Slice | What | State |
|---|---|---|
| 1 | `food_logs.edit_revision` | Pending migration + rollback; tested |
| 2 | `foods.edit_revision`, `values_modified`, validators, reusable-food helper, edit and insert functions (idempotent inserts, source replacement) | Pending migration + rollback; tested |
| 3 | `nutrition-write-core.js`, `api/nutrition-write.js`, client paths incl. "Save as my own food" | Code behind default-off flags |
| 4 | Inserts and source replacement through the boundary; quarantine + panel plausibility re-applied at write time | Code behind flags; tested |
| 5 | v2 nullable fiber/sugar (`nutrientsV2` at the adapters, `nuSupplementalV2`, totals/indicator), provider-vs-personal reuse (`nuPersonalVersion`) and labels | Code; adapters additive; UI behind flag |
| 6 | R2 legacy-write monitor, R3 enforcement (+ client TRUNCATE/TRIGGER revoke), inventory gate test | Pending migrations + rollbacks; tested |

**Technical ceilings vs nutritional validity (owner, 2026-12-09):** the bounds (name ≤ 200 chars,
numbers ≤ 1,000,000 with ≤ 6 decimals, servings ≤ 10,000, dates 2000..today+366, request size) are
safety limits only. Nutritional validity stays with the existing rules, now also applied at the
write boundary: quarantine (`food-quarantine.js`) and the panel plausibility rule (`api/_panel.js`:
`panelSane` for every provider panel, `energyAgrees` for label-derived panels, `computedEnergyPlausible`
for USDA-computed ones) whenever the serving weight is known; when it is not, the weight-free rules
still apply to the per-serving values (release doc §1). Manual entries and personal versions are
the member's own values and are never blocked by plausibility.

**Residual limits (documented, not hidden):**
- Provider values arrive from the client; the boundary re-checks identity and plausibility but does
  not re-fetch the provider record. Re-fetching by FDC id/GTIN is a possible later hardening.
- Provider adapters before this change stored unreported fiber/sugar as 0; those historical zeros are
  never reinterpreted (`nuSupplementalV2` treats only `nutrientsV2` nulls as unknown).
- A personal version reused from recents/saved meals/favorites is logged as the member's own food; the
  provider reference is kept for labelling only.
- With the flag off nothing changes for any member; the boundary columns are requested only with it.

**Activation sequence (each step needs its own approval):** apply slice-1 then slice-2 migrations in a
disposable environment and PostgreSQL 17.6 (fixtures #4 workflow, kept separate from #2) → apply to production → enable the
route and client flag for the test account → everyone → apply R2 monitor → when counts stay at zero,
apply R3 enforcement (includes the permission change). Rollbacks run in reverse order; slice-1 recovery
refuses while slice 2 is applied.
