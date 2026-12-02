# Adaptive goal Programs — architecture and pilot plan (4.3.9H)

**Status (2026-12-02):** direction and pilot **approved by the owner**; nothing built. This is the
engineering plan for review. Roadmap authority: `docs/ROADMAP.md` §4.3.9-L, item 4.3.9H. The owner's
proposal (with the gym baseline tab) is the "Proposal: Fewer, Adaptive Programs" doc.

**Approved (owner, 2026-12-02):**

1. Move toward fewer, goal-based Programs that adapt to the person, instead of one Program per
   goal × experience × equipment combination.
2. Pilot it with a home-equipment version of Muscle Gain, behind a feature flag.

**Not approved, each needs its own explicit approval:** production database changes (schema or data),
catalog additions, Stripe changes, publishing any Program or Routine, retiring or editing any existing
Program, turning the flag on for real users, and merging any PR.

All 9 existing Programs stay intact throughout the pilot.

---

## 1. Binding requirements

| # | Requirement | Proved by |
|---|---|---|
| R1 | Adapt to goal, experience, actual equipment, training frequency, workout length and individual progression | Weekly review matrix (§7), replayed for every cell |
| R2 | Experience changes programming decisions (split, volume, effort, exercise complexity), not only difficulty or load | Matrix shows different sessions and weekly sets per experience |
| R3 | Each supported day count (2–6) keeps its own split; no single rotation cycled at every frequency | Test: home schedule = gym schedule for 2–6 days, each day count distinct |
| R4 | Preserve workout length, progression, Plateau, scheduling and optional cardio | Full suite unchanged; locked gym baseline byte-identical |
| R5 | Equipment compatibility enforced per exercise | Test across every inventory: no built session contains an unsupported exercise |
| R6 | When a movement can't be covered, restructure the workout; never force an unsuitable substitution | Weekly sets per muscle within the agreed range of baseline, or the cell fails |
| R7 | Bodyweight-only stays genuinely equipment-free | The reviewed equipment-free allowlist stays the only source; existing tests extended to setups |
| R8 | Review the missing movements and propose catalog additions (equipment, instructions, progression) | §6; owner approval before any catalog row |
| R9 | Glute Builder keeps its specialised programming | Pilot touches no Glute Builder data; test |
| R10 | No disruption to customers, purchases, enrollments, history or progression data | Migrations insert only; test that every existing Muscle Gain Routine and length plan is unchanged |
| R11 | Muscle Gain full gym is the quality baseline | Locked fixture of the 20 day-count × length cells (§7) |

## 2. Facts this plan rests on (verified 2026-12-02)

- **Schedules** (`schedules.js`, `PROGRAM_SCHEDULES.muscle_gain`): 2 days Full Body A/B · 3 days A/B/C ·
  4 days Upper A, Lower A, Upper B, Lower B · 5 days Push A, Pull A, Legs A, Upper B, Lower B · 6 days
  Push/Pull/Legs A and B. This already satisfies R3 for Muscle Gain.
- **Routines:** Muscle Gain has 16 `program_routines` rows. 13 are distinct and scheduled. `push`, `pull`
  and `legs` are byte-identical to `push_a`, `pull_a`, `legs_a` and appear in no schedule (legacy keys).
  All 16 have a `length_plan`.
- **Not every Program has per-frequency splits:** `advanced_muscle` and `advanced_home_strength` use the
  same Upper/Lower A/B rotation at 2–6 days; `home_strength` cycles Full Body A/B/C with conditioning.
  Under R3 these need real per-frequency splits before they become a level or setup.
- **Length:** `workout-duration.js` builds a session from its Routine and its `length_plan`; plans
  reference `exercise_id`s (essential, minSets, trim, add). The gym baseline fits all 20 day-count ×
  length cells today.
- **Experience** (`profiles.training_experience`) is read only by recommendation ranking
  (`personalization-core.js`). No programming decision uses it today.
- **Equipment:** `profiles.gym_access` has three values (`full_gym`, `home_basic`, `bodyweight`).
  `exercises.equipment` is a single tag, so it can't say that Dumbbell Press also needs a bench.
  Equipment-free is an explicit reviewed allowlist of 38 exercise ids (`exercise-filters.js`), enforced
  by Program slug (`EQUIPMENT_FREE_PROGRAMS`), and mirrored in `workout.html` and `progression.js`.
- **Storage contract:** `program_routines` is unique on `(program_id, session_key)`. `workout.html`
  `loadProgramSession` reads it by session key with `.maybeSingle()`. `program.html`,
  `program-bodyweight.html`, `workout-complete.html`, `program-catalog.js` and `api/routine-admin.js` also
  read the table. **A second row per session key in `program_routines` would break those readers.**
- **History:** Program launches store `program_slug` and `session_key` on `workouts`, not
  `template_id` (only template launches set it, `workout.html` `startTemplateSession`). Progression and
  Plateau key on `exercise_id`.
- **No feature-flag system exists.**
- **Home catalog coverage:** the 47 Muscle Gain exercises include 6 with no home-kit equivalent in the
  catalog: vertical pull (Lat Pulldown, Neutral-Grip Lat Pulldown), leg curl (Leg Curl, Seated Leg Curl),
  leg extension, calf raise (all catalog calf raises are Machine), lat isolation (Straight-Arm Pulldown)
  and the optional cardio (Incline Treadmill Walk).

## 3. Architecture

### 3.1 Who decides what

| Input | Decides | Where |
|---|---|---|
| Goal | Which Program | `personalization-core.js` (unchanged in the pilot) |
| Experience | Level (Foundation / Advanced) and the experience rules inside a level | New: `program-variants.js` |
| Equipment list | Which exercise fills each slot; fallback when none fits | New: `program-variants.js` |
| Training days | Which session keys, i.e. the split | `schedules.js` (unchanged) |
| Workout length | Sets and exercises inside each session | `workout-duration.js` (unchanged) |
| Performance | Next load or reps; Plateau | `progression.js`, `bodyweight-progression.js` (unchanged) |

### 3.2 Authoring model: slots

Each session is authored once as an ordered list of **slots**. A slot has a movement role (for example
`squat`, `horizontal_push`, `knee_flexion`), the target muscle, and per-setup **ranked options**. Each
option is a catalog exercise plus its prescription (sets, rep range, rest, notes). A slot also has an
optional **beginner option** and one **fallback** for when no option fits the person's equipment.

The slot spec is the **authoring source only**. It is checked in as a reviewed fixture and generates,
per setup, an ordinary Routine (`workout_templates.exercises`) plus its own `length_plan`. Runtime code
therefore sees ordinary Routines, and `workout-duration.js`, `progression.js` and Plateau run unchanged
(R4). The full-gym setup of Muscle Gain is today's Routines exactly; the slot spec for it is derived
from them and a test proves the generated gym output equals the live fixture byte for byte (R11).

### 3.3 Equipment model (R5, R7)

- **Vocabulary:** `dumbbells`, `adjustable_bench`, `flat_bench` (implied by `adjustable_bench`),
  `resistance_bands`, `door_anchor`, `pull_up_bar`, `kettlebell`, `sliders`, `step`, `cardio_machine`.
  `full_gym` means everything.
- **Per-exercise requirements:** a reviewed table `exercise_id → any-of [all-of [equipment]]` (Dumbbell
  Press → `[['dumbbells','flat_bench']]`). For the pilot it lives in code, like the equipment-free list,
  so it needs no schema change. **Fail closed:** an exercise absent from the table is not available to a
  non-gym setup.
- **Equipment-free** stays the reviewed allowlist. The rule extends from "this Program is equipment-free"
  to "this Program, or this setup, is equipment-free". `bodyweight_foundations` and `bodyweight_fat_loss`
  behave exactly as today. Sliders, door anchors, steps and bars never join the allowlist.

### 3.4 Runtime pipeline (flag on only)

1. Load the session exactly as today (`loadProgramSession`, unchanged query).
2. If the flag is on and the person's setup is not full gym, load the session's variant for that setup
   (§3.6). No variant → today's session, unchanged.
3. `WorkoutDuration.build(variant, variant.lengthPlan, minutes)`, unchanged.
4. `ProgramVariants.adapt(built, { inventory, experience, slotSpec, completedInProgram })`:
   - **Experience:** apply the beginner option where a slot names one; apply the starting-volume ramp
     (§3.7).
   - **Equipment:** for each exercise the inventory can't support, take the slot's next ranked option.
     If none fits, apply the slot's fallback (§3.5).
   - Re-estimate. If the result no longer fits the length tolerance, report `fits: false`, as
     `workout-duration.js` does. Never silently cut.
5. Render. Every change is listed, as length changes are today. A resumed workout rebuilds the same
   variant: the setup is remembered per workout, as the chosen length is (`wkt_len_<id>`).

`adapt` is pure (no DOM, fetch, DB or clock), never mutates inputs, and keeps `exercise_id`, rep range,
rest and notes of every exercise it keeps.

### 3.5 Restructuring (R6)

A fallback is one of:

- `move_sets`: add the missing slot's sets to a named exercise in the same session that trains the same
  target muscle, capped at +2 sets on that exercise. Example: no door anchor or bar → the vertical-pull
  sets go to Dumbbell Row.
- `option`: a different movement that trains the same muscle well enough to count (Heels-elevated
  Goblet Squat for knee extension).
- `drop`: allowed only if the weekly check (§7) still passes for that cell.

A fallback never puts in an exercise for a different target muscle just to fill a slot. Weekly sets per
muscle are the arbiter: a cell that drops below the agreed range fails the matrix.

### 3.6 Storage (phase 5, needs approval)

To keep every current reader untouched, variants do **not** go into `program_routines`. Proposed:

- New table `program_routine_variants (id, program_routine_id → program_routines.id, setup, routine_id
  → workout_templates.id, length_plan jsonb, slot_spec jsonb)`, unique `(program_routine_id, setup)`,
  RLS mirroring `program_routines_read_entitled`. Existing `program_routines` rows, Routines and plans
  are not edited.
- **Routine read policy (Codex review, PR #156).** `workout_templates_select` lets a non-author read a
  platform Routine only through a matching `program_routines.routine_id`. A Routine linked only from
  `program_routine_variants` would be invisible to every entitled member except its author. Phase 5
  therefore also extends that policy with a second `EXISTS` path, through the variant's parent
  `program_routines` row and its Program, keeping exactly the same conditions: `is_platform`,
  `visibility = 'published'`, and the same purchase / membership entitlement. This is a policy change
  and needs its own owner approval with the migration.
- **Non-author test:** validation must use an entitled account that is **not** the Routine author (and
  an unentitled one that must see nothing), because the author's own-row path would mask this failure.
- `profiles.equipment text[]` (nullable; null = derive from `gym_access` as today).
- The person's setup is derived from the equipment list, not stored per enrollment, so
  `user_programs.schedule_keys` and `current_index` are unchanged.
- History needs no new column: a variant launch sets the existing `workouts.template_id` to the variant
  Routine (a code change only, behind the flag), so a workout records which version ran. Gym launches
  keep today's insert unchanged.

Until phase 5, the pilot reads variants from a checked-in fixture behind the flag (test account only).

### 3.7 Experience rules (R2)

| | Beginner | Intermediate | Advanced |
|---|---|---|---|
| Level | Foundation | Foundation | Advanced (Advanced Muscle) |
| Split per day count | Muscle Gain's | Muscle Gain's | Its own; must become per-frequency first (§2) |
| Starting volume | First 2 × training-days workouts in this Program: essentials at `minSets`, others one set fewer (never below 2) | Full | Full |
| Effort note | Stop 2–3 reps short of failure | 1–2 reps short | 0–1 reps short on the last set |
| Exercise choice | Beginner option where a slot names one | Standard option | Harder options |

"Weeks 1–2" is counted in completed workouts, not by date, so `adapt` stays clock-free. The ramp and the
effort notes are new programming rules: in the pilot they apply to the home setup only, so the gym
baseline stays fixed. Rep ranges are chosen by the agent for progression (owner preference); the owner
approves the workouts.

### 3.8 What does not change

`schedules.js`, `workout-duration.js`, `progression.js` and Plateau rules, `bodyweight-progression.js`,
`personalization-core.js` ranking, entitlement, Stripe, Glute Builder content and splits, every existing
Program, Routine, length plan, purchase, enrollment and workout.

## 4. Pilot scope

**In:** Muscle Gain, Foundation level, home setup. 13 home workouts (one per scheduled session key; the
legacy `push`/`pull`/`legs` keys stay gym-only), each with its own length plan and beginner options;
the equipment model; restructuring; the experience rules; Swap and the picker respecting equipment in a
home session; an equipment checklist in Profile; a code-level flag with a test-account allowlist.

**Home kit written for:** adjustable dumbbells, adjustable bench, resistance bands with a door anchor.
Pull-up bar optional (Pull-Up / Chin-Up, consistent with roadmap 4.3.9X.3).

**Out:** bodyweight setup, Advanced level, Fat Loss, Glute Builder, recommendation changes, pricing, the
Store, publishing, retiring or merging any Program.

## 5. Baseline

`benchmarks/muscle-gain-duration-fixtures.js` (live snapshot, B sessions per migration
`20261129053249`) is locked in phase 1. Weekly working sets per primary muscle, built by
`workout-duration.js` (cardio excluded):

| Days | Len | Chest | Back | Sh | Bi | Tri | Quads | Ham | Glutes | Calves | Core |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | 30 | 3 | 6 | 3 | 0 | 0 | 5 | 2 | 0 | 0 | 2 |
| 2 | 45 | 4 | 7 | 6 | 0 | 0 | 7 | 5 | 0 | 0 | 3 |
| 2 | 60 | 4 | 10 | 6 | 3 | 3 | 7 | 6 | 0 | 0 | 3 |
| 2 | 90 | 7 | 13 | 10 | 6 | 6 | 7 | 8 | 0 | 6 | 6 |
| 3 | 30 | 6 | 9 | 3 | 0 | 0 | 8 | 4 | 0 | 0 | 2 |
| 3 | 45 | 7 | 10 | 9 | 0 | 0 | 10 | 8 | 0 | 0 | 3 |
| 3 | 60 | 7 | 16 | 9 | 3 | 3 | 10 | 12 | 0 | 0 | 3 |
| 3 | 90 | 10 | 19 | 16 | 9 | 9 | 11 | 14 | 0 | 6 | 6 |
| 4 | 30 | 6 | 11 | 4 | 0 | 0 | 8 | 10 | 2 | 0 | 2 |
| 4 | 45 | 8 | 13 | 5 | 4 | 4 | 13 | 12 | 3 | 4 | 3 |
| 4 | 60 | 8 | 14 | 9 | 6 | 6 | 17 | 13 | 3 | 8 | 9 |
| 4 | 90 | 16 | 18 | 16 | 6 | 6 | 22 | 15 | 6 | 13 | 18 |
| 5 | 30 | 6 | 13 | 9 | 2 | 2 | 10 | 9 | 2 | 0 | 2 |
| 5 | 45 | 11 | 18 | 12 | 7 | 7 | 14 | 11 | 3 | 4 | 3 |
| 5 | 60 | 11 | 18 | 12 | 8 | 8 | 17 | 12 | 3 | 8 | 15 |
| 5 | 90 | 19 | 25 | 20 | 11 | 9 | 22 | 14 | 6 | 13 | 21 |
| 6 | 30 | 7 | 14 | 14 | 4 | 4 | 10 | 6 | 4 | 0 | 2 |
| 6 | 45 | 14 | 22 | 18 | 10 | 10 | 16 | 7 | 4 | 4 | 3 |
| 6 | 60 | 15 | 22 | 18 | 10 | 10 | 20 | 9 | 4 | 8 | 18 |
| 6 | 90 | 20 | 30 | 24 | 14 | 15 | 26 | 11 | 8 | 11 | 24 |

Every cell fits its target length today. Some 90-minute 5- and 6-day sessions end at 68–75 min because
their add lists run out; that is approved behaviour and the home version is held to the same standard.

## 6. Catalog additions (proposed; owner approval required)

| Exercise | Fills | Needs | Progression path | Fallback when missing |
|---|---|---|---|---|
| Band Lat Pulldown | Vertical pull (5 sessions) | bands + door anchor (high) | heavier band → kneel farther back → 3 s lowering → Pull-Up / Chin-Up once a bar is declared | Pull-up bar: Pull-Up / Chin-Up; neither: `move_sets` to Dumbbell Row |
| Slider Leg Curl | Leg curl (5 sessions) | sliders, or a towel on a smooth floor | eccentric only, both legs → full, both → eccentric only, one leg → full, one leg | `move_sets` to Dumbbell RDL / Single-Leg RDL |
| Band Leg Extension | Leg extension (3 sessions) | bands + door anchor (low) + bench or chair | heavier band → 1 s pause at the top → 3 s lowering → more reps | `option`: Heels-elevated Goblet Squat |
| Single-Leg Dumbbell Calf Raise | Calves | dumbbell + step | both legs → one leg → one leg + dumbbell → 2 s pause at the bottom | both legs on flat floor |
| Dumbbell Pullover | Lat isolation | one dumbbell + flat bench | heavier → slower lowering → longer pause at the stretch | `move_sets` to Dumbbell Row |
| Brisk Walk | Optional cardio | none (outdoors or any treadmill) | longer → hill route | March in Place (existing) |

Each needs full metadata (movement pattern, primary and secondary muscles, tracking type, instructions,
tips) and a launch demo (gate G7) before it can appear in a published Program. None is equipment-free.

## 7. Review matrix and validation

**Matrix:** 3 experience levels × 5 day counts × 4 lengths = 60 weekly cells per setup. The pilot owns the
40 Foundation cells (beginner, intermediate) for the home setup; the 20 advanced cells stay on Advanced
Muscle, unchanged.

**How the 13 workouts cover it:** day count selects session keys (§2); each of the 13 sessions × 4 lengths
= 52 built versions; experience rules give up to 104 versions. All are generated from the 13 written
workouts.

**Automated checks** (a new strict benchmark run by `npm run verify`), for every cell and for 4 equipment
lists (full home kit; no door anchor; no bench; home kit + pull-up bar), 160 runs:

1. Every session fits its target length within the existing tolerance.
2. Weekly sets per muscle are at least 80% (rounded down) of the gym baseline, and every muscle the
   baseline trains that week is still trained.
3. Every exercise is supported by the equipment list (R5); no equipment-free violation (R7).
4. Home schedule equals the gym schedule for each day count (R3).
5. Gym output is byte-identical to the locked baseline (R4, R11).
6. After phase 5: an entitled non-author account can load every home variant Routine, and an unentitled
   account loads none (RLS).

**Owner review on device:** one beginner and one intermediate week at 2 days/45 min, 3/60, 4/30, 5/45 and
6/90. Together these cover all 13 workouts and all 4 lengths.

**Pilot success test:** owner approves the 13 home workouts · every matrix cell passes · Plateau,
progression and history behave the same on home exercises · switching setup keeps the same session
and day · every existing Muscle Gain Routine, purchase, enrollment and workout unchanged · `npm run
verify` green · Codex finds nothing blocking.

## 8. Phases

| Phase | Ships | Production data | Gate |
|---|---|---|---|
| 0 Direction | Roadmap 4.3.9H, this plan, Codex architecture review | none | owner merges |
| 1 Baseline lock | Fixture + strict test that fails if gym output changes | none | owner merges |
| 2 Shared engine | `program-variants.js` + `program-variants.test.js`: vocabulary, requirement table, `adapt`, fallbacks, experience rules, weekly matrix check | none | owner merges |
| 3 Catalog additions | Migration for the 6 exercises, review copy + dry run first | inserts 6 `exercises` rows | owner approves applying |
| 4 Home workouts | 13 slot specs, generated Routines and length plans, 160-run report, side-by-side review | none | owner approves the 13 workouts |
| 5 Storage | `program_routine_variants`, `profiles.equipment`, the `workout_templates_select` extension, home variant rows inserted | new table, column and policy path; inserts only | owner approves applying |
| 6 Wiring | Train / workout load variants, today-only setup switch, Profile equipment checklist, Swap and picker gate; flag off except test account | none | owner merges (deploys) |
| 7 Validation | Matrix green, device review weeks, one full workout per day count, production parity check | read-only | owner signs off |

Then: owner decides whether to enable for real home users. Bodyweight setup, Advanced level, Fat Loss,
and any merge or retirement of standalone Programs are separate decisions.

## 9. Questions for review

1. Is a separate `program_routine_variants` table the right way to keep the `(program_id, session_key)`
   contract and every `.maybeSingle()` reader intact?
2. Is applying `adapt` **after** `workout-duration.build` sound, given length plans reference exercise
   ids, and is the re-estimate / `fits:false` rule sufficient?
3. Is a code-level requirement table (fail closed) adequate for the pilot, before a catalog column?
4. Is the 80% weekly-sets floor per muscle the right automated quality bar, and is "primary muscle only"
   counting acceptable?
5. Any reader of `program_routines`, `workouts` or `progression.js` that the variant path could break,
   including setting `template_id` on variant Program launches?
