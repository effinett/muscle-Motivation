# Adaptive Programs — catalog release 3: DRAFT release package (for owner approval)

> **Status: DRAFT — prepared 2026-12-10, NOT applied.** Guarded draft preparation was approved by the
> owner on 2026-12-10. Catalog migration, publication and Gym Visual purchases each need a separate
> approval. Nothing here changes a Program, Routine, user record or permission. Following the release 1
> and 2 process (`docs/adaptive-programs-catalog-release-2.md`).

## 1. What it does

| # | Exercise | Equipment tag | Needs | Equipment-free | Joins family |
|---|---|---|---|---|---|
| 1 | Suitcase Carry | Dumbbell | one dumbbell | no | carry (unilateral) |
| 2 | Standing Band Hip Adduction | Band | band + door anchor | no | hip-adduction |
| 3 | Bodyweight Step-Up | Bodyweight | a step | no (reviewed exclusion) | lunge (sagittal) |
| 4 | Standing Bent-Knee Calf Raise | Bodyweight | nothing | **yes** | calf-raise (bent knee) |
| 5 | Band Face Pull | Band | band + door anchor | no | face-pull |
| 6 | Band Glute Kickback | Band | band + door anchor | no | glute-kickback |
| 7 | Bodyweight Donkey Kick | Bodyweight | nothing | **yes** | glute-kickback |
| 8 | Side-Lying Hip Abduction | Bodyweight | nothing | **yes** | hip-abduction |
| 9 | Floor Dumbbell Fly | Dumbbell | dumbbells | no | fly (reduced range) |
| 10 | Bodyweight Good Morning | Bodyweight | nothing | **yes** | good-morning (hinge drill) |

- Catalog **177 → 187** rows; Bodyweight-tagged **59 → 64**; equipment-free allowlist **43 → 47**
  (the four equipment-free rows are the proposal to confirm at approval time).
- **Two changes to existing rows**, each proven in SQL to touch nothing else:
  1. The bare alias `step up` is **dropped** from Dumbbell Step-Up (`eb94f2b0-…`); it keeps `db step up`.
     No row owns the plain words afterwards, so "step up" now asks which one is meant (weighted or
     unweighted) instead of silently picking the weighted exercise.
  2. Band Chest Press (`6d7b582c-…`): `instructions` and `tips` only (section 3).
- Source of truth: `benchmarks/home-catalog-additions-3.js`. Generated, pending (never under
  `supabase/migrations`): `supabase/pending/phase_439h_home_catalog_additions_3.sql` and
  `…_3_recovery.sql` (`benchmarks/build-home-catalog-migration-3.js`; tests prove the files match).
- Deferred (no programming need yet): every other proposed variation.

## 2. Fingerprints

Production read-only, 2026-12-10, latest migration `20261205231336`:

| | rows | Bodyweight | sorted-id md5 | full-row md5 |
|---|---|---|---|---|
| before | 177 | 59 | `5b195d9cc61eb986463bacab928227c8` | `974c6fb21ff8d6ba0631aaa580d39a96` |
| after | 187 | 64 | `77ff364e3477aeb2761242c3a23a7c15` | — |

SQL SHA-256 (draft; regenerate after any change to the rows):
`phase_439h_home_catalog_additions_3.sql` `ce7162a0861eb3e0587bbd3434c78307ba9c48ed5b34d63ade7e20279cd719e0`,
recovery `610ca18a15ef9820dbe864a739c25471266af0d3b5154ebaf57869309c6492fe`.

## 3. Band Chest Press text (both approved setups)

Only `instructions` and `tips` change. The exact before and after text is pinned in the SQL and in
the recovery. The new text covers both setups, with safety notes:

- **Anchored:** secure the band behind you at chest height (a door anchor on a closed door that
  opens away from you), face away, handles at the chest, step forward until the band is taut.
- **Wrapped:** loop the band across the upper back and under the armpits, an end in each hand, staggered stance.
- Safety: check the band for nicks before every set and never use a damaged one; in the wrapped setup
  keep the band low across the shoulder blades (not the neck) and hold both ends firmly; in the
  anchored setup make sure the anchor sits fully in the door frame.

The Programs equipment rule for this exercise (bands only versus band plus anchor) belongs to #178
and is **not** touched here.

## 4. Trainer decisions, overlaps and aliases

- **Suitcase Carry ↔ Farmer Carry:** related, symmetric, never Best (a one-sided carry trains
  anti-lateral flexion; a farmer carry is bilateral grip and trap work). In the Swap list both stay
  isolates because Swap candidates share a primary muscle (Core versus Traps).
- **Bodyweight Good Morning** is a hinge drill. It is capped to **related** against loaded hinges
  (Romanian, conventional and trap-bar deadlifts, swings, single-leg hinges); it is Best only for the
  loaded Good Morning and Back Extension. *Trainer confirmation requested for Back Extension as Best.*
- **Standing Bent-Knee Calf Raise:** related to every other calf raise, never Best (it is a floor-based soleus emphasis; Seated Calf Raise is not offered).
- **Bodyweight Step-Up ↔ Dumbbell Step-Up:** same movement (Best). The alias `step up` is dropped
  from the weighted row (above). Bodyweight Step-Up needs a step, so it is **not** equipment-free.
- **Box Jump ↔ Step-Up: not encoded.** Different training intents (power versus strength) never
  substitute, and that rule is tested symmetric. *Needs your decision:* a one-way bridge
  (Box Jump → Step-Up only) is possible, with its own shared-classifier test update; recommended only if
  a Program needs it.
- **Floor Dumbbell Fly:** flagged reduced-range, so it ranks after an equivalent full-range candidate. Band Face Pull,
  Band Glute Kickback, Donkey Kick and Side-Lying Hip Abduction join their existing families.
- Aliases are lowercase and unique across the catalog (SQL checks every name and alias token). A
  redundant alias equal to the exercise's own name was removed during review.

## 5. Dry run (local PostgreSQL 16, synthetic 177-row replica of the production catalog)

Ran the unmodified pending files against a replica built from the repository's 177 fixture rows
(the two touched rows set to their production "before" text and aliases; the full-row fingerprint
re-pinned to the replica). Results:

| Scenario | Result |
|---|---|
| FRESH | inserts 10, drops the alias, rewrites the text; 187 rows, 64 Bodyweight, md5 `77ff364e…` |
| REPLAY | verified no-op, no write |
| Recovery (unreferenced) | back to 177 rows; every row byte-identical to the start |
| Recovery again | verified no-op |
| An existing row changed before FRESH | aborts, nothing written |
| A touched row (alias list) differs | aborts |
| One of the ten ids already present | aborts (PARTIAL/DIVERGED) |
| An existing alias collides with a new token | aborts |
| Recovery with a workout, PR or template referencing an addition | aborts, nothing deleted |

This is not a production run: it proves the SQL logic, not production data. The production row
fingerprint is checked by the SQL itself at apply time. PostgreSQL 17.6 (production) was not
available locally; nothing in the SQL uses a version-specific feature.

## 6. Swap, filters and Programs on 187

- Swap: 44 of the 177 lists change; additions only join lists or push out a tier tail; nothing is
  reordered or moved between tiers; no addition is offered as "not a replacement" (tests in
  `exercise-substitution.test.js`). Notable: Barbell Back Squat's related list gains Bodyweight Step-Up in
  place of Forward Lunge (last slot), Face Pull gains Band Face Pull as Best, and Cable Kickback gains
  Band Glute Kickback and Bodyweight Donkey Kick as Best.
- Four new equipment-free rows; the Bodyweight Programs may therefore use them (a Program change is a
  separate decision). The committed Programs requirement survey is pinned to the live 177 rows and is
  regenerated when this release is applied.
- Resolver: new names and aliases resolve; bare "step up" asks (family match, no id).

## 7. Release steps (each needs the owner's go-ahead)

1. Approve the exact SQL (SHA-256 above, regenerated if anything changes).
2. Apply through the tracked mechanism (`apply_migration`); verify 187 rows, 64 Bodyweight, md5, the alias
   and text, then move the file to `supabase/migrations` under its version.
3. Regenerate the Programs survey against 187; confirm the four equipment-free ids.
4. Gym Visual (5.1.6-L) for the ten exercises: separate approval and spend.

## 8. Deployment compatibility

Application code reads the catalog from the database; every release 3 behavior in code is keyed by
exercise name and is inert until the rows exist. Deploying the code first is safe; applying the SQL
first is also safe (the old code treats the new rows as ordinary exercises).
