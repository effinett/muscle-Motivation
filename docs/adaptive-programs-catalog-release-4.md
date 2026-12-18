# Catalog release 4: Front Raise and Upright Row families (DRAFT, NOT APPLIED)

Roadmap 4.3.9H, QA-10. The owner authorized a guarded draft implementation on 2026-12-17 (handoff on #179 and #203). The fitness review is `docs/adaptive-programs-catalog-proposal-4.md` (PR #215). **Nothing here is applied.** Applying needs the owner's separate approval of the exact SQL and recovery, and the guard now carries the full-row fingerprint from the owner-approved read-only production read of 2026-12-17 (see Guard).

**Why.** Front Raise and Upright Row are each the only member of their family. Swap has nothing direct or close to offer for either, and a band-only home has no version of either.

| # | Exercise | Equipment | Needs (physical) | Equipment-free | Class vs the existing member |
|---|---|---|---|---|---|
| 1 | Cable Front Raise | Cable | gym (no home entry) | no | **direct** to Front Raise |
| 2 | Band Front Raise | Band | resistance bands (stand on the band; no anchor) | no | close (elastic resistance) |
| 3 | Plate Front Raise | Plate | gym (no home entry) | no | close (grip: two hands on one plate) |
| 4 | Cable Upright Row | Cable | gym (no home entry) | no | **direct** to Upright Row |
| 5 | Dumbbell Upright Row | Dumbbell | dumbbells | no | **close** by default (grip: independent hand paths) |
| 6 | Band Upright Row | Band | resistance bands | no | close (elastic resistance) |

Dumbbell Upright Row stays close unless direct equivalence is demonstrated and reviewed (owner, 2026-12-17). The engine records this as a `grip: 'independent'` variant detail, so Upright Row ↔ Dumbbell Upright Row differs only in `['grip']`.

## The four independent attributes (`exercise-requirements.js`)

1. **Resistance.** No row is bodyweight.
2. **Physical requirement.** The band and dumbbell versions get home-kit `REQUIREMENTS` rows. The cable and plate versions get none, so they are gym only (fail closed). Every note is null, because the equipment tag already says what is needed.
3. **Difficulty.** Each row keeps its family's difficulty: raises are beginner, upright rows intermediate.
4. **Program eligibility: none.** No row is in the equipment-free pool or the no-equipment list. No Program, Routine, variant or fixture prescribes any of them, and a test searches the repository to enforce that. Adding one to a Program is its own review.

## Upright Row text

The text asks for controlled execution and a comfortable range, and never forces anyone higher. Every Upright Row instruction says "slowly" and "only as high as feels comfortable for your shoulders". Every tip says "There is no height to reach", followed by "stop below any pinching". A test rejects target-height wording ("until your elbows reach", "to shoulder height", "as high as you can", "pull higher" and similar).

## What changes in code (inert until the rows exist)

- **`exercise-core.js`:** six name-keyed family entries and two variant details. A test rebuilds the engine without these lines and proves that every one of the 187 × 186 existing pairs classifies identically.
- **`exercise-requirements.js`:** three `REQUIREMENTS` rows. The #214 hash pin still holds for every other row. `program-variants.test.js` checks that the draft rows are exactly the reviewed list, and fails once a draft row is in the catalog, so the exception has to be removed then.
- **`exercise-suitability.test.js` and `program-variants.test.js`:** draft names and ids may be absent from the catalog only while they are absent. Every other key keeps the original check.

## Synthetic 193-row validation (`home-catalog-additions-4.test.js`)

- `validateExerciseCatalog` passes on 187 + 6 rows. No new name or alias collides with an existing one or with another new one.
- **Swap:** for every existing exercise, the Best and Other lists keep the same members, order, tier and class once new rows are removed. Exactly two references gain rows: Front Raise (Cable first, direct) and Upright Row (Cable first, direct; Dumbbell close).
- **Resolver:** every new name and alias resolves to its own row. None of the 259 benchmark queries changes its resolution, match type, confidence or existing candidate order. The bare word "raise" (`ambiguous-raise`, `disc-raise-core`) was already an ambiguous chooser; it gains Plate Front Raise as its last choice.
- **Eligibility:** nothing is equipment-free. `canPerform` passes only with the stated kit, and the cable and plate versions need a full gym.
- The 187-row fixture md5 equals production's recorded `77ff364e…7c15`.

## Guard

The full-row fingerprint was read on 2026-12-17 by an owner-approved, read-only production query (ChatGPT, recorded on #216 and the #179 checkpoint), with exactly the algorithm the guard re-computes:

```sql
SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C")) FROM public.exercises e;
```

It is recorded in `BEFORE.fullFp` and pinned by `home-catalog-additions-4.test.js`, which also refuses any JSONB or differently delimited hash. FRESH re-computes it under the table lock and aborts before any write if any column of any of the 187 rows changed since that read. Then the collision check runs. If the catalog changes before approval, the file is regenerated from a new read and re-approved. Without a recorded value the generator still emits the `'UNREAD'` sentinel, and FRESH always aborts.

| | rows | Bodyweight | sorted-id md5 | full-row md5 |
|---|---|---|---|---|
| before | 187 | 64 | `77ff364e3477aeb2761242c3a23a7c15` | `ae39e8d34880b94dda2c34c6d9843113` (production, 2026-12-17) |
| after | 193 | 64 | `f7f94a46d0b70444093d687ec0aa1641` | — |

Files (generated by `benchmarks/build-home-catalog-migration-4.js`, test-pinned):
- `supabase/pending/phase_439h_home_catalog_additions_4.sql`. Inserts only, with the release 1–3 state machine: FRESH, byte-identical REPLAY, and abort for anything else. REPLAY also requires the 187 original rows to match the recorded full-row fingerprint (owner round 4): counts, ids, the sorted-id md5 and the six additions are not enough on their own.
- `supabase/pending/phase_439h_home_catalog_additions_4_recovery.sql`. Deletes the six only while nothing references them. It checks five FK columns, three JSON columns, `program_routine_variants`, and the proposed `workouts.prescription` snapshot when that column exists. It refuses if any addition was edited after release. It carries the same recorded fingerprint: RELEASED deletes only while the other 187 rows match it, the no-op certifies a baseline only when they match it, and without a recorded value every state aborts.

## Local dry run (`benchmarks/dry-run-catalog-release-4.sh`)

Run on a disposable PostgreSQL 16 cluster with a synthetic 187-row replica built from the fixture. No production or customer data was used.

| Scenario | Result |
|---|---|
| S0: the unmodified file (production fingerprint) on the synthetic replica | aborts on the fingerprint (`df627de2…` ≠ `ae39e8d3…`): a stale or foreign fingerprint fails closed before any write |
| S1: FRESH, then REPLAY (scratch copy re-pointed at the replica fingerprint) | 187 → 193, then a verified no-op; existing rows byte-identical (`df627de2…` before and after) |
| S2: PARTIAL | aborts |
| S3: an existing row edited | aborts on the fingerprint |
| S4: recovery while a workout or a prescription snapshot references an addition | refused |
| S5: recovery after an addition was edited | refused |
| S6: recovery, then recovery again | back to 187 with the identical fingerprint, then a no-op |
| S7: an existing alias collides with a new alias (fingerprint re-pointed so the check is reached) | aborts on the collision |
| S8: a failure on the last of the six inserts | the whole statement rolls back (187 rows, md5 unchanged) |
| S9: recovery while a Phase 5 variant `slot_spec` references an addition | refused |
| S0b: the unmodified recovery on the synthetic replica | aborts on the fingerprint: not certified as the baseline, nothing written |
| S10: REPLAY after an original row was edited (counts, ids, md5 and the six still match) | aborts (DIVERGED) |
| S11: recovery RELEASED after an original row was edited | refused, nothing deleted |
| S12: recovery no-op on a baseline with an edited original row | refused, not certified |
| S13: recovery with no recorded fingerprint, before and after the release | aborts in both states |

## Before applying (owner decisions)

1. Done 2026-12-17: the read-only fingerprint read is recorded. Round 4 (same day) adds the original-row fingerprint to REPLAY and the recovery: pending SQL `af2406a2…d60d`, recovery `c062106a…96e6`. Both carry `ae39e8d3…`. If production's catalog changes before approval, read again and regenerate.
2. Approve the exact SQL and recovery. Code ships first: this PR merges before the data.
3. After applying, add the six rows to `benchmarks/exercise-fixtures.js` and remove the two draft exceptions (the tests enforce this). Record the applied version.
4. Equipment string `Plate` for Plate Front Raise. The proposal said `Other`; `Plate` reads better in the picker. Both normalize to the same `other` equipment, are gym-only (unknown tag, fail closed) and get no equipment chip. The test pins that equivalence. Needs the owner's confirmation with the SQL approval.
