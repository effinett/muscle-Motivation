# Adaptive Programs — catalog release 3: DRAFT release package (for owner approval)

> **Status: APPLIED to production 2026-12-10** (migration `20261210183917`, SQL sha256 `8a87219bf8cd01fc10f2fdd3fba1829378553844c5b0a57d0a9f694f754f66c3`). Code shipped first (#198 → main `7d8f338`), PostgreSQL 17.6 validation passed on the real 177-row fixture (private fixtures run 48609836632), then applied through `apply_migration`. Verified live: 187 rows, 64 Bodyweight, sorted-id md5 `77ff364e3477aeb2761242c3a23a7c15`, all 10 ids present, `step up` alias dropped from Dumbbell Step-Up. #178 (Band Chest Press gate) is a separate approval. The recovery file stays staged and unexecuted.

## 1. What it does

| # | Exercise | Equipment tag | Needs | Equipment-free | Joins family |
|---|---|---|---|---|---|
| 1 | Suitcase Carry | Dumbbell | one dumbbell | no | carry (unilateral) |
| 2 | Standing Band Hip Adduction | Band | band + low door anchor + **ankle strap** | no | hip-adduction |
| 3 | Bodyweight Step-Up | Bodyweight | a stable elevated surface (step item) | no (reviewed exclusion) | lunge (sagittal) |
| 4 | Standing Bent-Knee Calf Raise | Bodyweight | nothing (wall or counter for balance is optional) | **yes** | calf-raise (bent knee) |
| 5 | Band Face Pull | Band | band + door anchor | no | face-pull |
| 6 | Band Glute Kickback | Band | band + low door anchor + **ankle strap** | no | glute-kickback |
| 7 | Bodyweight Donkey Kick | Bodyweight | nothing (knee padding is optional) | **yes** | glute-kickback |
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

SQL SHA-256 (final for the 2026-12-10 trainer decisions; regenerate after any change to the rows):
`phase_439h_home_catalog_additions_3.sql` `8a87219bf8cd01fc10f2fdd3fba1829378553844c5b0a57d0a9f694f754f66c3`,
recovery `a5d71a2bedd999a8200c46eac42d5ed61daf76018f2f70f70250714bec237d81`.
(The earlier draft pair, `ce7162a0…19e0` / `610ca18a…92fe`, is superseded and must not be applied.)
The code that goes with them is the commit that contains these files; the exact head is recorded in the
checkpoint when it is approved.

## 3. Band Chest Press text (both approved setups)

Only `instructions` and `tips` change. The exact before and after text is pinned in the SQL and in
the recovery. The new text covers both setups, with safety notes:

- **Anchored:** secure the band behind you at chest height (a door anchor on a closed door that
  opens away from you), face away, handles at the chest, step forward until the band is taut.
- **Wrapped:** loop the band across the shoulder blades, below the neck and under the arms, an end in each hand
  with a firm grip, staggered stance.
- Safety: check the band for nicks before every set and never use a damaged one; in the wrapped setup
  keep the band across the shoulder blades (never on the neck) and keep a firm grip on both ends; in the
  anchored setup make sure the anchor sits fully in the door frame.

**Gate sequencing (trainer, 2026-12-10).** The equipment rule for this exercise becomes "bands only OR bands
plus anchor" in PR #178. That change must land **after** this text is applied and verified in production,
so the wrapped setup is never offered as eligible before its safe instructions exist. This release
therefore leaves the gate anchor-only (pinned by a test with this note), and the order is: this code →
this data → #178. A band alone or an anchor alone with no band stays ineligible either way.

## 4. Trainer decisions, overlaps and aliases

- **Suitcase Carry ↔ Farmer Carry:** related, symmetric, never Best (a one-sided carry trains
  anti-lateral flexion; a farmer carry is bilateral grip and trap work). In the Swap list both stay
  isolates because Swap candidates share a primary muscle (Core versus Traps).
- **Bodyweight Good Morning** is a hinge drill. It is capped to **related** against loaded hinges
  (Romanian, conventional and trap-bar deadlifts, swings, single-leg hinges), and — trainer decision
  2026-12-10 — **Related in both directions** to Back Extension (bench-supported, different resistance
  profile) and to the loaded barbell Good Morning (technique drill versus loaded work, a different
  prescription). The reason is carried as a `note` on the suggestion ("Technique drill versus loaded or
  supported work; the prescription differs.").
- **Bodyweight Donkey Kick** is **Related** (never Best) to the loaded Cable Kickback and Band Glute Kickback, both
  ways (supported bent-knee position, no load), with the note "Bodyweight, supported position; lighter than a loaded
  kickback." The two loaded kickbacks stay close to each other. Knee padding is optional.
- **Standing Bent-Knee Calf Raise:** wall or counter contact is optional (balance only), so it stays equipment-free.
- **Band Hip Adduction and Band Glute Kickback** need a safe ankle attachment: a new equipment item `ankle_strap`
  (a padded ankle cuff a band clips to) is required in addition to the band and the low anchor. A band and an anchor
  alone never establish it, and the pull-up assistance loop band never stands in for it. The Profile checklist will list it.
- **Standing Bent-Knee Calf Raise:** related to every other calf raise, never Best (it is a floor-based soleus emphasis; Seated Calf Raise is not offered).
- **Bodyweight Step-Up ↔ Dumbbell Step-Up:** same movement (Best). The alias `step up` is dropped
  from the weighted row (above). Bodyweight Step-Up needs a step, so it is **not** equipment-free.
- **Box Jump → Bodyweight Step-Up: one-way Related (trainer, 2026-12-10).** Box Jump (power) can point to the
  Step-Up as a lower-impact option, with the note "No jump; changes power intent." It is listed apart (never
  Best), the reverse stays unavailable, and Related means it is never taken automatically for required power
  work. The classifier stays symmetric everywhere else: a test pins the Box Jump / Step-Up pair as the only
  asymmetric pair in the catalog.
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

**What "byte-identical" does and does not establish.** The replica pinned timestamps, so that run shows
CONTENT restored. In production the `updated_at` trigger advances `updated_at` on the two touched rows on
apply AND on recovery. So after a recovery the two rows are content-identical but not timestamp-identical, and the
recorded full-row fingerprint (which includes `updated_at`) no longer matches: applying this release a second time
aborts until a new baseline has been read and verified. The migration and recovery state this in their headers and
the recovery prints it. The pair was revised on 2026-12-10, so section 5 describes the earlier draft's scenarios;
one targeted PostgreSQL 17.6 run on the final pair (full reference fixture, triggers, FRESH with the actual hash,
REPLAY, recovery including timestamps, referenced-addition refusal, edited-addition refusal, drift with no writes)
is required before production approval.

**Local re-check of the revised pair (PostgreSQL 16, synthetic replica with the `updated_at` trigger and a
`program_routine_variants` stand-in; logic only, NOT the required 17.6 run).** FRESH 177 → 187 / 64 Bodyweight / md5
`77ff364e…`; REPLAY no-op; recovery 187 → 177 and its replay no-op; every drift, partial, collision and
referenced-addition case aborts with nothing written; new cases pass: an edited addition is refused (187 rows
kept), a `program_routine_variants` reference is refused, the two touched rows' `updated_at` moves on apply and
recovery (2 rows), the full-row fingerprint therefore differs after recovery, and re-applying then aborts until a
new baseline is read. Scenario list for the single 17.6 run: FRESH with the actual SHA-256, REPLAY, recovery
including timestamps, referenced-addition refusal, edited-addition refusal, variant-table reference refusal, and
drift with no writes.

**Recovery safeguards added 2026-12-10:** `program_routine_variants` (when it exists) is locked before its JSON
columns are searched for the ten ids, so nothing can start using an addition between the check and the delete; and
the recovery refuses to delete an addition that is no longer byte-identical to its approved row (a materially edited
addition holds work), exactly as it refuses a referenced one.

## 6. Swap, filters and Programs on 187

- Swap: 45 of the 177 lists change (44 list changes plus Box Jump's new one-way Related Step-Up); additions only join lists or push out a tier tail; nothing is
  reordered or moved between tiers; no addition is offered as "not a replacement" (tests in
  `exercise-substitution.test.js`). Notable: Barbell Back Squat's related list gains Bodyweight Step-Up in
  place of Forward Lunge (last slot), Face Pull gains Band Face Pull as Best, Cable Kickback gains
  Band Glute Kickback as Best and Bodyweight Donkey Kick as **Related**, and Box Jump gains Bodyweight Step-Up as Related.
- Four new equipment-free rows; the Bodyweight Programs may therefore use them (a Program change is a
  separate decision). The committed Programs requirement survey is pinned to the live 177 rows and is
  regenerated when this release is applied.
- Resolver: new names and aliases resolve; bare "step up" asks (family match, no id).

## 7. Release steps (each needs the owner's go-ahead)

Order matters: **catalog-aware code goes out BEFORE the data.**

1. Merge and deploy this branch's code (inert until the rows exist: every behavior is keyed by exercise name and
   `ankle_strap` is only read by the two new band rows). Catalog-aware code first means no deployed page ever
   meets a row it does not understand.
2. Approve the exact SQL (SHA-256 in section 2) after the targeted PostgreSQL 17.6 run (section 5).
3. Apply through the tracked mechanism (`apply_migration`); verify 187 rows, 64 Bodyweight, md5, the alias and
   text, then move the file to `supabase/migrations` under its version.
4. Regenerate the Programs survey against 187; confirm the four equipment-free ids.
5. Only now merge PR #178 (Band Chest Press: bands only OR bands + anchor), after confirming the production text.
6. Gym Visual (5.1.6-L) for the ten exercises: separate approval and spend.

## 8. Deployment compatibility

Application code reads the catalog from the database; every release 3 behavior in code is keyed by
exercise name and is inert until the rows exist. **Deploy the code first, then apply the data.** (An earlier
draft said either order was safe; that is true for the old code, but the catalog-aware code first is the
approved order because it removes any window where the data is live and the code is not.)
