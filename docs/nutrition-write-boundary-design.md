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
                        public.nutrition_apply_log_edit_v1(...)   SECURITY DEFINER, service_role only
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

## v2 nutrients (decision 4)

Implemented in later slices through the shared core (#191's inactive null-aware scaling is the
start): provider adapters keep null for unreported fiber/sugar, saves and snapshots keep JSON/SQL
null, totals mark partial data. The boundary function stores exactly what the route sends: a
present key with `null` stores NULL, an absent key leaves the column unchanged. Old clients keep
v1 zero-coercion until R3 forces a refresh; their historical zeros are not reinterpreted.

## Slices

1. `food_logs.edit_revision` (#192, pending migration).
2. `foods.edit_revision` + `nutrition_apply_log_edit_v1` for edits that keep the log's source,
   with version-aware manual reusable-food write or link preservation; disposable DB tests
   (this change).
3. Route `/api/nutrition-write` (edit), `NQ_RULES_VERSION`, client edit path behind a flag.
4. Source replacement (USDA/OFF/manual) and the insert path through the boundary.
5. v2 nutrient adapters, display indicator, saved-meal/favorite/recent paths.
6. Enforcement trigger (R3) and old-client refresh messaging; full compatibility matrix.
