# Roadmap 4.3.9H phase 3 — catalog additions: dry-run review

**Status (2026-12-03):** the ten exercises, their equipment requirements, the equipment-free
classifications and the two-leg → single-leg calf progression are **owner-approved**. The migration is
prepared and dry-run, and **held, not applied**: the owner asked for the Swap findings (§6) to be
addressed first (`docs/swap-suitability-audit.md`, roadmap §10.16). Applying the migration and
activating the engine each need a separate go-ahead.

## 1. What would change

- **Migration** `supabase/pending/phase_439h_home_catalog_additions.sql`, generated from the single source
  `benchmarks/home-catalog-additions.js` by `benchmarks/build-home-catalog-migration.js` (a test proves they
  match). It inserts exactly ten `public.exercises` rows and nothing else: no update, delete, DDL, other
  table, Routine, Program or permission change. Same three-state guard as CP4b: FRESH (exact 160-row
  baseline) → insert and verify; REPLAY → verified no-op; anything else aborts before writing.
- **Repository** (this PR, draft): the equipment-free list (+3), the default equipment-free calf progression,
  the engine requirement rows, one picker rule, the `is_bodyweight` comment, fixtures and tests.

## 2. The ten rows

Full instructions and tips (safety notes are in the tips, as the catalog has no safety field):
`benchmarks/home-catalog-additions.js`.

| Exercise | Tag (resistance) | Requires | Category · pattern · force | Primary (secondary) | Difficulty | Unilateral | Tracking | Aliases |
|---|---|---|---|---|---|---|---|---|
| Dumbbell Floor Press | Dumbbell | dumbbells | Horizontal Push · horizontal_push · push | Chest (Triceps) | beginner | no | weight_reps | db floor press, floor press |
| Band Lat Pulldown | Band | resistance_bands + door_anchor | Vertical Pull · vertical_pull · pull | Lats (Biceps) | beginner | no | weight_reps | band pulldown, resistance band lat pulldown, banded lat pulldown |
| Dumbbell Pullover | Dumbbell | dumbbells + flat_bench | Vertical Pull · isolation · pull | Lats (Chest) | beginner | no | weight_reps | db pullover, dumbbell lat pullover |
| Slider Leg Curl | Bodyweight | sliders | Hinge · isolation · pull | Hamstrings (Glutes) | intermediate | no | bodyweight_reps | sliding leg curl, towel leg curl, slider hamstring curl |
| Band Leg Extension | Band | resistance_bands + door_anchor + flat_bench, or resistance_bands + door_anchor + sturdy_chair | Squat · isolation · push | Quads | beginner | yes | weight_reps | banded leg extension, resistance band leg extension, band knee extension |
| Standing Bodyweight Calf Raise | Bodyweight | nothing (equipment-free) | Calves · isolation · push | Calves | beginner | no | bodyweight_reps | bodyweight calf raise, calf raise no weight |
| Single-Leg Bodyweight Calf Raise | Bodyweight | nothing (equipment-free) | Calves · isolation · push | Calves | beginner | yes | bodyweight_reps | single leg calf raise, one leg calf raise |
| Standing Dumbbell Calf Raise | Dumbbell | dumbbells | Calves · isolation · push | Calves | beginner | no | weight_reps | dumbbell calf raise, db calf raise |
| Single-Leg Dumbbell Calf Raise | Dumbbell | dumbbells | Calves · isolation · push | Calves | intermediate | yes | weight_reps | single leg db calf raise, one leg dumbbell calf raise |
| Brisk Walk | Bodyweight | nothing (equipment-free) | Cardio · gait · push | Legs (Calves) | beginner | no | time | walk, outdoor walk, power walk |

The `Bodyweight` tag and `is_bodyweight` describe resistance. Only the three marked "nothing" join the
equipment-free list; Slider Leg Curl is a reviewed exclusion (`k_bodyweight_not_free`), like Pull-Up.

## 3. Equipment-free list diff (`exercise-filters.js`)

```diff
     'c84d3609-cca3-4652-a1ee-b119105aac1a', 'e4015387-bed0-43e2-9129-4ca3c2b67414',
+    // 4.3.9H phase 3 (owner-approved 2026-12-03)
+    '67b27413-bf52-4b97-948b-6fe80dbfc8db', '87af5d58-cc55-4cd2-96b5-1e6f97c0b4f3',
+    '445751b6-cf79-4253-ae21-92fbb71b1d57'
   ];
```

Standing Bodyweight Calf Raise, Single-Leg Bodyweight Calf Raise and Brisk Walk: 38 → 41. The tests read the
pool from the CP4d migration and the additions from this migration's `k_equipment_free`, so the list,
the migration and the catalog cannot drift. No Program workout changes.

## 4. Other repository changes

- **Calf progression** (`bodyweight-progression.js`): Standing Bodyweight Calf Raise → Single-Leg Bodyweight
  Calf Raise (10–15 reps) is the default equipment-free path; single-leg is terminal. A step is an optional
  range-of-motion variation, not a path step. Dumbbell calf raises add load outside v1.
- **Engine** (`program-variants.js`): requirement rows for the seven equipment additions. **Band Leg
  Extension** requires bands + the door anchor (fixed low) + a supported seat: `flat_bench` **or**
  `sturdy_chair`. `sturdy_chair` is an item only that exercise lists, so a chair never stands in for a
  bench anywhere else (tested). Owning a `step` adds an optional range-of-motion note to the four calf
  raises (never in a gym session). Safe household alternatives are recorded as data.
- **Picker** (`exercise-filters.js` `runDiscovery`): inside an equipment-free session the pool is always
  listed in full. Without this, the 40-row browse cap would have hidden Wall Slide from Bodyweight
  Foundations' browse list once the pool reached 41.
- **Comment** (`workout.html`): `is_bodyweight` means bodyweight resistance, not "needs no equipment".
- **Families** (`exercise-core.js`): each addition joins the curated family of the movement it performs
  (Floor Press → bench press, Band Lat Pulldown → pulldown, Pullover → pullover, Slider Leg Curl → leg curl,
  Band Leg Extension → leg extension, the four calf raises → calf raise; Brisk Walk is its own). Found by
  the Swap audit: without it the additions fell back to name-derived families, so Swap and the
  relationship graph missed that Slider Leg Curl is a leg curl. Tested.

## 5. Dry-run results

**Production preflight** (read-only SELECT running the migration's own checks against live production):
160 rows · 52 Bodyweight · sorted-id md5 `ddd0882c640a4f8711db351db625b051` · 0 of the 10 ids present ·
0 of the 10 names present · 0 uppercase aliases · 34 new name/alias tokens, 34 distinct · **0 collisions**.
Production is in the FRESH state the migration requires.

**Local execution** of the unmodified migration on PostgreSQL 16, `public.exercises` built from
`supabase/schema/current-schema.sql` and seeded with the 160 production ids (fingerprint identical):

| Scenario | Result |
|---|---|
| FRESH (exact production baseline) | Inserted 10 (160 → 170; Bodyweight 52 → 56; md5 `37a03cead5e0d6a2bdb7693f21745ac6`); existing 160 rows byte-identical |
| REPLAY (run again) | Verified no-op; state byte-identical |
| DIVERGED (one existing row missing) | Aborted: row count 159; nothing written |
| COLLISION (existing alias `walk`) | Aborted: 1 colliding token; nothing written |
| PARTIAL (one of the ten ids present) | Aborted: 1 of 10 ids present; nothing written |
| NAME CLASH (another exercise named Dumbbell Pullover) | Aborted: 1 of 10 names present; nothing written |

**Caught by the dry run and fixed:** the migration's self-check rejected an alias equal to its own name
(Single-Leg Dumbbell Calf Raise); the exercise-resolution benchmark showed the alias "dumbbell floor bench"
made "DB bench" ambiguous and put Floor Press above Dumbbell Press in the picker. Both corrected; the
benchmark is 226/226, including 15 new cases for the additions and their neighbours.

## 6. What changes for users once the migration is applied

The app loads the catalog from the database, so these take effect when the migration is applied, whatever
the repository state:

- **Search:** each addition resolves by name and alias; "calf raise", "leg curl", "leg extension",
  "pulldown" and "treadmill walk" still resolve to the existing gym exercises. Typing "hamstring" now also
  lists Slider Leg Curl (last) in the chooser.
- **Swap** under today's rules (same primary muscle group and tracking, ranked by shared metadata, name as
  the tie-break): **61 of 160 existing exercises** get a different list (48 before the families fix). The
  new exercises only join a list or push out the last entry of a tier; nothing is reordered or moves
  tier (tested). Of the 68 new suggestions, 26 are direct (same family), 9 close (same movement
  pattern), 7 related (squat ↔ lunge, row ↔ pulldown) and **26 are not replacements** (a compound lift
  ↔ an isolation exercise). The owner judged these, e.g. Band Leg Extension for a squat and Slider Leg
  Curl for a deadlift, not acceptable; the same flaw already affects 251 of today's 1,027 suggestions.
  Audit and proposal: `docs/swap-suitability-audit.md`.

| Existing exercise | Gains (suitability) | Loses |
|---|---|---|
| Assisted Pull-Up | Band Lat Pulldown (close) | Neutral-Grip Lat Pulldown |
| Back Extension | Slider Leg Curl (not a replacement) | — |
| Band Chest Press | Dumbbell Floor Press (direct) | Decline Bench Press |
| Band Row | Band Lat Pulldown (related) | Neutral-Grip Lat Pulldown |
| Band Squat | Band Leg Extension (not a replacement) | Walking Lunge |
| Barbell Row | Dumbbell Pullover (not a replacement), Band Lat Pulldown (related) | Close-Grip Lat Pulldown, Lat Pulldown |
| Bench Press | Dumbbell Floor Press (direct) | Band Chest Press |
| Cable Fly | Dumbbell Floor Press (not a replacement) | Dumbbell Press |
| Cable Pullover | Dumbbell Pullover (direct) | — |
| Chest-Supported Dumbbell Row | Dumbbell Pullover (not a replacement), Band Lat Pulldown (related) | Lat Pulldown, Neutral-Grip Lat Pulldown |
| Chest-Supported Row | Band Lat Pulldown (related) | Neutral-Grip Lat Pulldown |
| Chin-Up | Band Lat Pulldown (close) | Neutral-Grip Lat Pulldown |
| Close-Grip Lat Pulldown | Band Lat Pulldown (direct) | Assisted Pull-Up |
| Conventional Deadlift | Slider Leg Curl (not a replacement) | — |
| Decline Bench Press | Dumbbell Floor Press (direct) | Band Chest Press |
| Donkey Calf Raise | Standing Dumbbell Calf Raise (direct), Standing Bodyweight Calf Raise (direct) | — |
| Dumbbell Fly | Dumbbell Floor Press (not a replacement) | Decline Bench Press |
| Dumbbell Press | Dumbbell Floor Press (direct) | Band Chest Press |
| Dumbbell Romanian Deadlift | Slider Leg Curl (not a replacement) | — |
| Dumbbell Row | Dumbbell Pullover (not a replacement) | Close-Grip Lat Pulldown |
| Forward Lunge | Band Leg Extension (not a replacement) | Dumbbell Squat |
| Good Morning | Slider Leg Curl (not a replacement) | — |
| Hack Squat | Band Leg Extension (not a replacement) | Walking Lunge |
| Incline Bench Press | Dumbbell Floor Press (direct) | Band Chest Press |
| Incline Dumbbell Press | Dumbbell Floor Press (direct) | Band Chest Press |
| Incline Push-Up | Dumbbell Floor Press (close) | Dumbbell Press |
| Incline Treadmill Walk | Brisk Walk (close) | — |
| Inverted Row | Dumbbell Pullover (not a replacement) | Close-Grip Lat Pulldown |
| Knee Push-Up | Dumbbell Floor Press (close) | Dumbbell Press |
| Lat Pulldown | Band Lat Pulldown (direct) | Assisted Pull-Up |
| Lateral Lunge | Band Leg Extension (not a replacement) | Dumbbell Squat |
| Leg Curl | Slider Leg Curl (direct) | — |
| Leg Extension | Band Leg Extension (direct) | — |
| Leg Press | Band Leg Extension (not a replacement) | Walking Lunge |
| Leg Press Calf Raise | Standing Dumbbell Calf Raise (direct), Standing Bodyweight Calf Raise (direct) | — |
| Lying Leg Curl | Slider Leg Curl (direct) | — |
| Machine Chest Press | Dumbbell Floor Press (direct) | Decline Bench Press |
| Machine Row | Band Lat Pulldown (related) | Neutral-Grip Lat Pulldown |
| Neutral-Grip Lat Pulldown | Band Lat Pulldown (direct) | Assisted Pull-Up |
| Pec Deck | Dumbbell Floor Press (not a replacement) | Dumbbell Press |
| Pendlay Row | Dumbbell Pullover (not a replacement) | Close-Grip Lat Pulldown |
| Pull-Up | Band Lat Pulldown (close) | Neutral-Grip Lat Pulldown |
| Push-Up | Dumbbell Floor Press (close) | Dumbbell Press |
| Reverse Lunge | Band Leg Extension (not a replacement) | Dumbbell Squat |
| Romanian Deadlift | Slider Leg Curl (not a replacement) | — |
| Seated Calf Raise | Standing Dumbbell Calf Raise (direct), Standing Bodyweight Calf Raise (direct) | — |
| Seated Leg Curl | Slider Leg Curl (direct) | — |
| Single-Arm Lat Pulldown | Band Lat Pulldown (direct) | Assisted Pull-Up |
| Single-Leg Romanian Deadlift | Slider Leg Curl (not a replacement) | — |
| Smith Machine Bench Press | Dumbbell Floor Press (direct) | Decline Bench Press |
| Smith Machine Row | Band Lat Pulldown (related) | Neutral-Grip Lat Pulldown |
| Smith Machine Squat | Band Leg Extension (not a replacement) | Walking Lunge |
| Split Squat | Band Leg Extension (not a replacement) | Dumbbell Squat |
| Standing Calf Raise | Standing Dumbbell Calf Raise (direct), Standing Bodyweight Calf Raise (direct) | — |
| Stiff-Leg Deadlift | Slider Leg Curl (not a replacement) | — |
| Straight-Arm Pulldown | Dumbbell Pullover (close) | — |
| Sumo Deadlift | Slider Leg Curl (not a replacement) | — |
| T-Bar Row | Dumbbell Pullover (not a replacement), Band Lat Pulldown (related) | Close-Grip Lat Pulldown, Lat Pulldown |
| Trap Bar Deadlift | Slider Leg Curl (not a replacement) | — |
| Wall Push-Up | Dumbbell Floor Press (close) | Dumbbell Press |
| Wide-Grip Lat Pulldown | Band Lat Pulldown (direct) | Assisted Pull-Up |


## 7. Migration safety

| Requirement | How it is met | Evidence |
|---|---|---|
| Applied content = reviewed content | The file is generated from the reviewed rows and a test fails if they differ. Before applying, its sha256 is compared with the value below | `home-catalog-additions.test.js`; sha256 `47623d2b5cc0e1a63e9d7c9da95b8749e8cf84f89b81f60cbe122928ed2788d7` |
| Preflight rerun immediately before | The read-only preflight (§5) is run in the same session, right before `apply_migration`; any difference stops the release | Procedure, step 4 below |
| Atomic | One `DO` statement with no transaction control: any failed check rolls back every insert | Scenarios 3–6 wrote nothing |
| The 160 existing rows unchanged | The migration fingerprints every existing row before and after the insert and aborts on any difference; it contains no UPDATE or DELETE | Scenario 1; `home-catalog-additions.test.js` |
| Exactly 10 approved rows added | Post-checks: 170 rows, 56 Bodyweight, sorted-id md5 `37a03cea…`, each row byte-identical to the reviewed values | Scenarios 1–2 |
| Equipment-free list = 41 | `EQUIPMENT_FREE_EXERCISE_IDS` has 41 ids; tests pin it to CP4d's 38 and this migration's 3 | `exercise-filters.test.js` |
| Programs, enrollments, history, progressions unchanged | The migration only inserts into `exercises`. That table has one trigger (BEFORE UPDATE, so it never fires on insert) and five tables reference it (read 2026-12-03); an insert cannot change a referencing row | Read-only catalog query |
| Recovery | `supabase/pending/phase_439h_home_catalog_additions_recovery.sql` (below) | Recovery scenarios |
| No incompatible window | Repository code is inert without the rows (checked against today's 160: the equipment-free picker lists the same 38). Rows without the code only lack curated families and equipment-free admission | Release order below |

### Recovery

Deleting an exercise someone has used would clear its link on workout history and PRs (`ON DELETE SET NULL`)
and delete favorites and step-ups (`ON DELETE CASCADE`). Deactivating does not work either: the app's
catalog query does not read `is_active`. So recovery has two cases:

- **Before anyone uses the additions:** run the generated recovery script (owner approval). It deletes
  exactly the ten rows and returns the catalog to the exact 160-row baseline, but only after checking all
  eight places an exercise id is stored (5 foreign-key columns, 3 JSON columns: Routines, Program workouts
  and length plans). Otherwise it aborts with nothing written.
- **Once any are in use:** roll forward instead. Correct the affected row with a reviewed migration, or
  ship code that hides it. Never delete referenced rows.

Local results (same PostgreSQL 16 setup, stub tables for the eight reference columns):

| Scenario | Result |
|---|---|
| Apply, then recover (unused) | Removed 10 (170 → 160); catalog byte-identical to the original 160 |
| Recover again | Verified no-op |
| Re-apply after recovery | Inserts the 10 again (FRESH) |
| A logged workout uses Brisk Walk | Aborted: in use; nothing written |
| A Routine references Slider Leg Curl | Aborted: in use; nothing written |
| A favorite and a step-up exist | Aborted: in use; both kept |
| An addition was renamed since | Aborted; nothing written |
| An unrelated row was deleted since | Aborted: unexpected state |

## 8. Release order (each step needs the owner's go-ahead)

1. **Swap suitability fix** (separate PR, `docs/swap-suitability-audit.md`) merged and deployed, so the
   additions arrive under the improved rules instead of adding 26 cross-stimulus suggestions.
2. **Merge this PR** (deploys code that is inert until the rows exist).
3. Confirm the pending file's sha256 is `47623d2b5cc0e1a63e9d7c9da95b8749e8cf84f89b81f60cbe122928ed2788d7`.
4. Rerun the read-only preflight (§5); continue only on the exact FRESH state.
5. `apply_migration`; verify: 170 rows, md5 `37a03cead5e0d6a2bdb7693f21745ac6`, the ten rows byte-exact, and 41
   equipment-free ids that all resolve to active rows.
6. Follow-up PR: move the file to `supabase/migrations/<version>_phase_439h_home_catalog_additions.sql` and
   list it in the README's guarded data migrations.
