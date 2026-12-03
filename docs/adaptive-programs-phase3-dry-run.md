# Roadmap 4.3.9H phase 3 — catalog additions: dry-run review

**Status (2026-12-03):** prepared and dry-run for review. **Not applied.** The owner approved the ten
exercises for preparation and dry-run review (2026-12-03); applying the production migration and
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
- **Swap** (unchanged rules: same primary muscle group and tracking, ranked by shared metadata, name as the
  tie-break): **48 of 160 existing exercises** get a different list. The new exercises only join a list or
  push out the last entry of a tier; nothing is reordered or moves tier (tested). Incline Treadmill Walk
  gains its first alternative (Brisk Walk).

| Existing exercise | Gains | Loses |
|---|---|---|
| Assisted Pull-Up | Band Lat Pulldown | Neutral-Grip Lat Pulldown |
| Back Extension | Slider Leg Curl | — |
| Band Row | Band Lat Pulldown | Neutral-Grip Lat Pulldown |
| Band Squat | Band Leg Extension | Walking Lunge |
| Barbell Row | Dumbbell Pullover, Band Lat Pulldown | Close-Grip Lat Pulldown, Lat Pulldown |
| Cable Fly | Dumbbell Floor Press | Dumbbell Press |
| Cable Pullover | Dumbbell Pullover | — |
| Chest-Supported Dumbbell Row | Dumbbell Pullover, Band Lat Pulldown | Lat Pulldown, Neutral-Grip Lat Pulldown |
| Chest-Supported Row | Band Lat Pulldown | Neutral-Grip Lat Pulldown |
| Chin-Up | Band Lat Pulldown | Neutral-Grip Lat Pulldown |
| Conventional Deadlift | Slider Leg Curl | — |
| Donkey Calf Raise | Standing Dumbbell Calf Raise, Standing Bodyweight Calf Raise | — |
| Dumbbell Fly | Dumbbell Floor Press | Decline Bench Press |
| Dumbbell Romanian Deadlift | Slider Leg Curl | — |
| Dumbbell Row | Dumbbell Pullover | Close-Grip Lat Pulldown |
| Forward Lunge | Band Leg Extension | Dumbbell Squat |
| Good Morning | Slider Leg Curl | — |
| Hack Squat | Band Leg Extension | Walking Lunge |
| Incline Push-Up | Dumbbell Floor Press | Dumbbell Press |
| Incline Treadmill Walk | Brisk Walk | — |
| Inverted Row | Dumbbell Pullover | Close-Grip Lat Pulldown |
| Knee Push-Up | Dumbbell Floor Press | Dumbbell Press |
| Lateral Lunge | Band Leg Extension | Dumbbell Squat |
| Leg Curl | Slider Leg Curl | — |
| Leg Extension | Band Leg Extension | — |
| Leg Press | Band Leg Extension | Walking Lunge |
| Leg Press Calf Raise | Standing Dumbbell Calf Raise, Standing Bodyweight Calf Raise | — |
| Lying Leg Curl | Slider Leg Curl | — |
| Machine Row | Band Lat Pulldown | Neutral-Grip Lat Pulldown |
| Pec Deck | Dumbbell Floor Press | Dumbbell Press |
| Pendlay Row | Dumbbell Pullover | Close-Grip Lat Pulldown |
| Pull-Up | Band Lat Pulldown | Neutral-Grip Lat Pulldown |
| Push-Up | Dumbbell Floor Press | Dumbbell Press |
| Reverse Lunge | Band Leg Extension | Dumbbell Squat |
| Romanian Deadlift | Slider Leg Curl | — |
| Seated Calf Raise | Standing Dumbbell Calf Raise, Standing Bodyweight Calf Raise | — |
| Seated Leg Curl | Slider Leg Curl | — |
| Single-Leg Romanian Deadlift | Slider Leg Curl | — |
| Smith Machine Row | Band Lat Pulldown | Neutral-Grip Lat Pulldown |
| Smith Machine Squat | Band Leg Extension | Walking Lunge |
| Split Squat | Band Leg Extension | Dumbbell Squat |
| Standing Calf Raise | Standing Dumbbell Calf Raise, Standing Bodyweight Calf Raise | — |
| Stiff-Leg Deadlift | Slider Leg Curl | — |
| Straight-Arm Pulldown | Dumbbell Pullover | — |
| Sumo Deadlift | Slider Leg Curl | — |
| T-Bar Row | Dumbbell Pullover, Band Lat Pulldown | Close-Grip Lat Pulldown, Lat Pulldown |
| Trap Bar Deadlift | Slider Leg Curl | — |
| Wall Push-Up | Dumbbell Floor Press | Dumbbell Press |

Trainer's read: most are sensible home alternatives. Three patterns merit review: Band Leg Extension
appears as a "same target" option for squats and lunges (displacing Dumbbell Squat or Walking Lunge);
Slider Leg Curl appears for deadlifts (as Leg Curl already does); Dumbbell Floor Press takes Dumbbell
Press's place for push-ups on the name tie-break. Changing Swap's ranking would be a separate change.

## 7. Release order (when approved)

1. Owner approves applying the migration → apply with `apply_migration` (tracked), then verify the
   post-state (170 rows, md5 `37a03cead5e0d6a2bdb7693f21745ac6`, the ten rows byte-exact).
2. Move the file to `supabase/migrations/<version>_phase_439h_home_catalog_additions.sql` with its applied
   version, add it to the README's guarded data migrations, and merge this PR.

Merging first is also safe (the three equipment-free ids match no row until the migration exists), but
apply-then-merge keeps the repository and the database in step.
