# Adaptive goal Programs — architecture and pilot plan (4.3.9H)

**Status (2026-12-03):** direction and pilot **approved by the owner** (2026-12-02); owner decisions
D1–D13 incorporated below. **Phases 0, 1 and 2 are complete and merged** (PR #156, PR #158); the engine
is not loaded by any page. Phase 3 waits for the owner's catalog batch approval. This is the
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

**Owner decisions, 2026-12-03 (D1–D7):** D1 equipment is individual ownership with a reference kit (§3.3)
· D2 the 80% gym-volume figure is an automated review trigger, not a programming minimum (§7) · D3
beginner programming applies to the home variant only in the pilot, but the experience logic is
equipment-independent (§3.7) · D4 continuous personalization is an architectural requirement, recorded
but not authorized (§3.8) · D5 the six catalog additions need a full review package before approval
(§6) · D6 validation scope, a normal paying member and flag-off rollback (§7) · D7 the repeated-rotation
issues are tracked in the roadmap (`docs/ROADMAP.md` §10.15).

**Owner decisions, 2026-12-03, second round (D8–D13):** D8 Dumbbell Floor Press approved, as a good
alternative to a bench press, not an equivalent (shorter range of motion) · D9 Slider Leg Curl approved;
resistance type and required equipment are separate, and it is never equipment-free · D10 Brisk Walk is
the preferred alternative to the treadmill walk, March in Place the indoor one; both optional, and Brisk
Walk is equipment-free · D11 calf raises: bodyweight and dumbbell, two-leg and single-leg, considered with
a progression pathway · D12 exercise classification keeps five questions separate (§3.3a) · D13 phase 4
review shows the actual workouts, not only test results (§7). Phase 1 and Phase 2 approved and merged
(PR #158).

---

## 1. Binding requirements

| # | Requirement | Proved by |
|---|---|---|
| R1 | Adapt to goal, experience, actual equipment, training frequency, workout length and individual progression | Weekly review matrix (§7), replayed for every cell |
| R2 | Experience changes programming decisions (split, volume, effort, exercise complexity), not only difficulty or load | Matrix shows different sessions and weekly sets per experience |
| R3 | Each supported day count (2–6) keeps its own split; no single rotation cycled at every frequency | Test: home schedule = gym schedule for 2–6 days, each day count distinct |
| R4 | Preserve workout length, progression, Plateau, scheduling and optional cardio | Full suite unchanged; locked gym baseline byte-identical |
| R5 | Equipment compatibility enforced per exercise | Test across every inventory: no built session contains an unsupported exercise |
| R6 | When a movement can't be covered, restructure the workout; never force an unsuitable substitution | Restructuring rules (§3.5) plus the §7 evaluation; every review trigger carries a written explanation |
| R7 | Bodyweight-only stays genuinely equipment-free | The reviewed equipment-free allowlist stays the only source; existing tests extended to setups |
| R8 | Review the missing movements and propose catalog additions (equipment, instructions, progression) | §6; owner approval before any catalog row |
| R9 | Glute Builder keeps its specialised programming | Pilot touches no Glute Builder data; test |
| R10 | No disruption to customers, purchases, enrollments, history or progression data | Migrations insert only; test that every existing Muscle Gain Routine and length plan is unchanged |
| R11 | Muscle Gain full gym is the quality baseline: a comparison point, not a quota (D2) | Locked fixture of the 20 day-count × length cells (§5); deviations explained, never padded |
| R12 | Equipment is what the person owns, item by item, not a fixed category (D1) | The 4 test configurations (§3.3) produce different, valid sessions |
| R13 | Experience logic is equipment-independent and reusable for gym, home and bodyweight; in the pilot, beginner rules apply to the home variant only (D3) | Engine tests run the rules on gym, home and bodyweight sessions; gym baseline unchanged |
| R14 | Continuous personalization: equipment, experience, frequency and length can change without a new purchase, a restart or lost history (D4). **Recorded, not authorized** | §3.8; built only with owner approval |
| R15 | Turning the flag off restores today's experience with no data loss (D6) | §7 rollback test |

## 2. Facts this plan rests on (verified 2026-12-02)

- **Schedules** (`schedules.js`, `PROGRAM_SCHEDULES.muscle_gain`): 2 days Full Body A/B · 3 days A/B/C ·
  4 days Upper A, Lower A, Upper B, Lower B · 5 days Push A, Pull A, Legs A, Upper B, Lower B · 6 days
  Push/Pull/Legs A and B. This already satisfies R3 for Muscle Gain.
- **Routines:** Muscle Gain has 16 `program_routines` rows. 13 are distinct and scheduled. `push`, `pull`
  and `legs` are byte-identical to `push_a`, `pull_a`, `legs_a` and appear in no schedule (legacy keys).
  All 16 have a `length_plan`.
- **Not every Program has per-frequency splits:** `advanced_muscle` and `advanced_home_strength` use the
  same Upper/Lower A/B rotation at 2–6 days; `home_strength` uses the same Full Body A/B/C at every day
  count and only adds conditioning at 4–6. `home_fat_loss` (planned) and `bodyweight_fat_loss` (draft)
  show the same issue. Under R3 each needs real per-frequency splits before it becomes a level or setup;
  tracked as `docs/ROADMAP.md` §10.15.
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

### 3.3 Equipment model (R5, R7, R12)

**Ownership, not category.** The person's equipment is the list of items they own. `gym_access` stays as
today (it routes onboarding and recommendations); the item list decides exercises. Two people who both
"train at home" get different sessions if they own different things.

**Item vocabulary:** `dumbbells`, `adjustable_bench`, `flat_bench` (implied by `adjustable_bench`),
`resistance_bands`, `door_anchor`, `pull_up_bar`, `sliders` (a towel on a smooth floor counts), `step`
(a stair or sturdy box), `kettlebell`, `cardio_machine`. `full_gym` means everything.

**Reference kit (what the 13 home workouts are written for):**

| Item | Status | Why |
|---|---|---|
| Dumbbells (adjustable, or at least 3 pairs; adjustable to about 50 lb per hand recommended) | **Required** for the home setup | Main loading tool for every slot |
| Adjustable bench (flat + incline) | Optional, in the reference kit | Pressing, incline work, chest-supported rows, split squats, pullovers |
| Resistance bands with handles + door anchor | Optional, in the reference kit | Vertical pull, leg extension |
| Sliders, or a towel on a smooth floor | Optional, in the reference kit | Leg curl |
| Pull-up bar | Optional extra | Pull-Up / Chin-Up (roadmap 4.3.9X.3) |
| Step or stair | Optional extra | Full-range calf raises |

Without dumbbells the home setup does not apply; until a bodyweight setup exists, that person keeps
today's experience.

**The four test configurations:**

| | A. Dumbbells only | B. + adjustable bench | C. Reference kit | D. Fully equipped home |
|---|---|---|---|---|
| Owns | dumbbells | dumbbells, adjustable bench | dumbbells, adjustable bench, bands + door anchor, sliders | C + pull-up bar + step |
| Flat press | Dumbbell Floor Press* | Dumbbell Press | Dumbbell Press | Dumbbell Press |
| Incline press | sets moved to Dumbbell Floor Press* | Incline Dumbbell Press | Incline Dumbbell Press | Incline Dumbbell Press |
| Vertical pull | sets moved to Dumbbell Row | sets moved to Dumbbell Row | Band Lat Pulldown* | Chin-Up / Pull-Up (Band Lat Pulldown for beginners*) |
| Leg curl | sets moved to Dumbbell RDL | sets moved to Dumbbell RDL | Slider Leg Curl* | Slider Leg Curl* |
| Leg extension | sets moved to Goblet Squat | sets moved to Goblet Squat | Band Leg Extension* | Band Leg Extension* |
| Split squat | Walking Lunge | Bulgarian Split Squat | Bulgarian Split Squat | Bulgarian Split Squat |
| Supported row | Dumbbell Row | Chest-Supported Dumbbell Row | Chest-Supported Dumbbell Row | Chest-Supported Dumbbell Row |
| Lat isolation | sets moved to Dumbbell Row | Dumbbell Pullover* | Dumbbell Pullover* | Dumbbell Pullover* |
| Calves | Dumbbell or bodyweight calf raises* on the floor | same | same | on a step, full range |

\* in the catalog batch awaiting owner approval (§6); until it is applied those slots use their fallback.
With the batch, calves are always covered at home: the bodyweight calf raises need no equipment.

**Per-exercise requirements:** a reviewed table `exercise_id → any-of [all-of [items]]` (Dumbbell Press →
`[['dumbbells','flat_bench']]`; Dumbbell Row → `[['dumbbells']]`). For the pilot it lives in code, like
the equipment-free list, so it needs no schema change. **Fail closed:** an exercise absent from the table
is not available to a non-gym setup.

**Equipment-free** stays the reviewed allowlist. The rule extends from "this Program is equipment-free"
to "this Program, or this setup, is equipment-free". `bodyweight_foundations` and `bodyweight_fat_loss`
behave exactly as today. Sliders, door anchors, steps and bars never join the allowlist.

### 3.3a Exercise classification (D9, D12)

Five questions, answered separately. **No new catalog columns are needed.**

| Question | Answered by | Status |
|---|---|---|
| What resistance does it use? | Catalog `equipment` tag, `is_bodyweight`, `tracking_type` | Exists. The tag and `is_bodyweight` already mean bodyweight *resistance*: Pull-Up, Chin-Up, Ab Wheel Rollout, Box Jump, Back Extension and the hanging raises are tagged `Bodyweight` and need equipment |
| What must you have to do it? | `ProgramVariants.REQUIREMENTS` | Built (phase 2) |
| What does the person own? | Profile equipment list | Phase 5 |
| Safe household alternatives? | Defined per equipment item; owning a listed alternative counts as owning the item | Proposed (below); a data change to `ITEMS`, no new structure |
| Genuinely equipment-free? | The reviewed allowlist in `exercise-filters.js` only, never inferred from the tag or `is_bodyweight` | Exists |

**Household alternatives (proposed):** sliders ← a towel or paper plates on a smooth hard floor, paper
plates or furniture gliders on carpet · step ← the bottom stair or a sturdy low box (never a chair) ·
flat bench, door anchor, dumbbells, bands, pull-up bar ← none (pressing and rows need a stable bench; a
band tied to a handle or furniture is unsafe; improvised loads can't be tracked). An alternative is listed
only if it is safe for **every** exercise that requires the item.

**Picker note (recorded, not changed):** the picker's Bodyweight equipment filter follows resistance
(`exercise-filters.js` `getExerciseEquipment`: `is_bodyweight` maps an untagged row to Bodyweight), so it
already lists Pull-Up and Ab Wheel Rollout and will list Slider Leg Curl. It is not an equipment-free
filter; equipment-free Programs use the allowlist. A `workout.html` comment that described `is_bodyweight` as
"can be done without equipment" was corrected in phase 3 (2026-12-03): it means bodyweight resistance.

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
- `option`: a different movement that trains the same muscle well enough to count.
- `drop`: allowed only when the §7 evaluation, with a written reason, shows the week is still sound.

A fallback never puts in an exercise for a different target muscle just to fill a slot, and never adds
volume or a weaker exercise just to satisfy a number (D2). The §7 evaluation decides whether a deviation
from the gym baseline needs your review.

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

"Weeks 1–2" is counted in completed workouts, not by date, so `adapt` stays clock-free.

**Equipment-independent (R13, D3).** The experience rules read only the experience level, completed
workouts in the Program, training days and the session itself. They never read the equipment list or
the setup, so the same rules can later serve gym, home and bodyweight. Where they apply is a separate
policy setting; in the pilot it is the home setup only, so the gym baseline stays fixed. Extending it to
gym or bodyweight needs owner approval. Rep ranges are chosen by the agent for progression (owner preference); the owner
approves the workouts.

### 3.8 Continuous personalization (R14) — recorded, not authorized

Architectural requirements for the long-term design (D4). The pilot must not block them; building them
needs separate owner approval.

| # | Requirement | Builds on |
|---|---|---|
| CP1 | Changing equipment re-resolves the next session from the new list; no new purchase, no restart, history kept | Setup derived from the equipment list (§3.6), not stored per enrollment |
| CP2 | Changing experience switches the level and its rules at the next session; position in the Program is mapped, not reset | Same remap idea as training days |
| CP3 | Changing training frequency keeps the person's place | Exists: `pgRemapAllSchedules` keeps the current session key when the new schedule contains it |
| CP4 | A different length for one day never changes the saved default | Exists: a Train length choice applies to one session and never writes `profiles.workout_minutes`; a today-only setup switch follows the same rule |
| CP5 | Progression carries over only for the **same exercise** (same `exercise_id`) across setups and levels. It is never transferred between different exercises: a Goblet Squat never inherits a Barbell Back Squat load | Progression and Plateau already key on `exercise_id` |
| CP6 | Access follows the goal Program, so a setup or level change never needs another purchase | Pilot stays inside Muscle Gain, so no entitlement change |

### 3.9 What does not change

`schedules.js`, `workout-duration.js`, `progression.js` and Plateau rules, `bodyweight-progression.js`,
`personalization-core.js` ranking, entitlement, Stripe, Glute Builder content and splits, every existing
Program, Routine, length plan, purchase, enrollment and workout.

## 4. Pilot scope

**In:** Muscle Gain, Foundation level, home setup. 13 home workouts (one per scheduled session key; the
legacy `push`/`pull`/`legs` keys stay gym-only), each with its own length plan and beginner options;
the equipment model; restructuring; the experience rules; Swap and the picker respecting equipment in a
home session; an equipment checklist in Profile; a code-level flag with a test-account allowlist.

**Equipment:** written for the reference kit and validated on the four configurations in §3.3.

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

## 6. Catalog additions (owner-approved; released 2026-12-04 as migration `20261204142333`)

The full batch, with aliases, instructions, tips, safety, alternatives and progression for each exercise,
is in the proposal's **Catalog review** tab. Summary:

| Exercise | Fills | Tag · resistance | Requires | Pattern · primary (secondary) | Equipment-free |
|---|---|---|---|---|---|
| Dumbbell Floor Press | Flat press without a bench | Dumbbell · dumbbells | dumbbells | horizontal_push · Chest (Triceps) | No |
| Band Lat Pulldown | Vertical pull (5 sessions) | Band · band | bands + door anchor (high) | vertical_pull · Lats (Biceps) | No |
| Dumbbell Pullover | Lat isolation | Dumbbell · dumbbell | dumbbells + flat bench | isolation · Lats (Chest) | No |
| Slider Leg Curl | Leg curl (5 sessions) | Bodyweight · bodyweight | sliders or a household alternative | isolation · Hamstrings (Glutes) | No |
| Band Leg Extension | Leg extension (3 sessions) | Band · band | bands + door anchor (low) + a supported seat: flat bench or sturdy chair | isolation · Quads | No |
| Standing Bodyweight Calf Raise | Calves | Bodyweight · bodyweight | nothing (step optional) | isolation · Calves | **Yes** |
| Single-Leg Bodyweight Calf Raise | Calves | Bodyweight · bodyweight | nothing (wall for balance) | isolation · Calves | **Yes** |
| Standing Dumbbell Calf Raise | Calves | Dumbbell · dumbbells | dumbbells | isolation · Calves | No |
| Single-Leg Dumbbell Calf Raise | Calves | Dumbbell · dumbbell | dumbbells | isolation · Calves | No |
| Brisk Walk | Optional cardio finisher | Bodyweight · bodyweight | nothing | gait · Legs (Calves) | **Yes** |

March in Place (existing) stays as the indoor alternative to Brisk Walk.

**Calf pathway (owner decision 2026-12-03):** the default equipment-free progression is two-leg floor
raises → single-leg floor raises (Standing → Single-Leg Bodyweight Calf Raise, 10–15 reps, in
`bodyweight-progression.js`). A step is an optional range-of-motion variation shown when the person owns
one, never a path step. With dumbbells, Standing Dumbbell → Single-Leg Dumbbell adds load outside the
bodyweight path. Load never carries over between them (CP5).

**Seat rule:** a sturdy chair satisfies only Band Leg Extension's seating requirement; it never stands in
for a bench anywhere else (`sturdy_chair` appears in no other requirement row).

**Released (2026-12-04):** migration `supabase/migrations/20261204142333_phase_439h_home_catalog_additions.sql` (generated
from `benchmarks/home-catalog-additions.js`), dry-run on PostgreSQL 16 and preflighted read-only against
production; report: `docs/adaptive-programs-phase3-dry-run.md`. Aliases settled by the dry run: Floor
Press uses `db floor press`, `floor press`; Single-Leg Dumbbell Calf Raise uses `single leg db calf raise`.
Each addition also joins the curated family of the movement it performs (`exercise-core.js`). A
guarded recovery script stays in `supabase/pending/` (owner approval only, never automatic). Applied after
the Swap suitability fix (roadmap §10.16) with the owner's approval; release record in the dry-run report §10.

**Approving the batch covers:** the 10 rows; adding the 3 equipment-free exercises to the allowlist
(which also makes them available in Swap and the picker inside Bodyweight Foundations, with no workout
change); and the household-alternatives list. Applying it is phase 3: a reviewed migration, a dry run and
a Codex review, then the owner's go-ahead. Each exercise needs its launch demo (gate G7) before it can
appear in a published Program.

## 7. Review matrix and validation

**Matrix:** 3 experience levels × 5 day counts × 4 lengths = 60 weekly cells per setup. The pilot owns the
40 Foundation cells (beginner, intermediate) for the home setup; the 20 advanced cells stay on Advanced
Muscle, unchanged.

**How the 13 workouts cover it:** day count selects session keys (§2); each of the 13 sessions × 4 lengths
= 52 built versions; experience rules give up to 104 versions. All are generated from the 13 written
workouts.

**Hard checks** (any failure blocks; run for all 40 Foundation cells × every home equipment combination,
i.e. dumbbells plus any subset of the 7 optional items (6 at first; the loop band added in catalog release
2) = 128 combinations, 5,120 runs (2,560 before the loop band); beginner and intermediate inside the 40; the 4 configurations of §3.3 are the ones shown side by side):

1. Every exercise is supported by the configuration's equipment (R5); no equipment-free violation (R7).
2. Each day count uses its own split, equal to the gym schedule (R3).
3. Every session fits its target length within the existing `workout-duration.js` tolerance.
4. Gym output is byte-identical to the locked baseline (R4, R11).
5. Progression and Plateau: home exercises behave as gym ones; nothing is transferred between different
   exercises (CP5).
6. No unresolved exercise: every exercise a session or its length plan can add has a home slot. (The
   engine already reports an unslotted exercise in `unresolved`; the matrix makes it a failure.)

**Missing equipment, tested 2026-12-03** on the merged engine: all 64 combinations × 4 lengths with a test
draft of Upper A (256 runs). No exercise was removed without a reported reason; no session had more total
sets than the gym version or ran over its length. Vertical pull was lost in the 128 runs without a pull-up
bar and flagged every time (Band Lat Pulldown closes this). 32 runs removed and reported Incline Dumbbell
Press, which the 90-minute length plan adds and the draft did not slot, which is why check 6 exists.

**Evaluation and review triggers** (D2; a trigger asks for review and a written explanation, it never
fails the build and never adds volume automatically). Per cell and muscle, compared with the gym baseline:

| Measure | How it is counted | Review trigger |
|---|---|---|
| Direct volume | Working sets on the exercise's primary muscle | — (reported) |
| Indirect volume | Working sets where the muscle is secondary (raw count) | — (reported) |
| Effective weekly volume | Direct + 0.5 × indirect (the only place the 0.5 weight applies) | Below 80% of the gym cell |
| Movement coverage | Movement patterns trained that week | A pattern the gym cell trains is missing |
| Exercise difficulty | Beginner / intermediate / advanced mix, and load ceiling for home | Shown for the owner's judgement |
| Recovery | Most direct sets for one muscle in one session; the same muscle trained hard in back-to-back scheduled sessions | Worse than the gym cell |
| Duration | Minutes against the target | Outside tolerance is a hard fail (above) |

Every trigger appears in the review report with its explanation, written when the workout is authored
(for example: "calves 0 sets at 2 days / 30 min — the gym version is also 0").

**Permissions and regressions:** after phase 5, a **normal paying member** (an entitled account that is
not the Routine author) loads every home variant, an unentitled account loads none, and the owner account
is never the only test account. The full test suite and strict benchmarks stay green.

**Flag-off rollback (R15):** turning the flag off brings back today's Train and workout experience on the
next load. Home workouts already logged stay in history with their exercises and progression; an
in-progress home workout resumes as saved; enrollment position is unchanged; nothing is deleted.

**Phase 4 review package (D13).** The owner reviews the actual workouts, not only these results. For
each of the 13 home workouts, beside its gym version: exercise order, sets, rep ranges and rest; estimated
duration at 30/45/60/90 minutes; equipment each exercise needs and what changes per equipment combination;
beginner adjustments (options, ramp, effort notes); weekly direct, indirect and effective volume per muscle
for every day count and length; and every meaningful deviation from the locked gym baseline with its
reason. The aim is the best workout for each person's circumstances, not a passing matrix.

**Owner review on device:** one beginner and one intermediate week at 2 days/45 min, 3/60, 4/30, 5/45 and
6/90. Together these cover all 13 workouts and all 4 lengths.

**Pilot success test:** owner approves the 13 home workouts · every matrix cell passes · Plateau,
progression and history behave the same on home exercises · switching setup keeps the same session
and day · every existing Muscle Gain Routine, purchase, enrollment and workout unchanged · `npm run
verify` green · Codex finds nothing blocking.

## 8. Phases

| Phase | Ships | Production data | Gate |
|---|---|---|---|
| 0 Direction — **done** (PR #156) | Roadmap 4.3.9H, this plan, Codex architecture review | none | owner merges |
| 1 Baseline lock — **done** (PR #158) | Fixture + strict test that fails if gym output changes | none | owner merges |
| 2 Shared engine — **done** (PR #158) | `program-variants.js` + `program-variants.test.js`: equipment items, reference kit and 4 configurations, requirement table, `adapt`, fallbacks, equipment-independent experience rules, weekly evaluation and review triggers. Not loaded by any page | none | owner merges |
| 3 Catalog additions — **done** (released 2026-12-04, migration `20261204142333`; record: `docs/adaptive-programs-phase3-dry-run.md` §10) | Migration for the 10 exercises, the 3 allowlist additions and household alternatives; review copy + dry run first | inserts 10 `exercises` rows | owner approves the batch, then applying |
| 4 Home workouts — **approved in principle with conditions (owner 2026-12-06; `docs/adaptive-programs-phase4-conditions.md`); revision 4 (never over) approved 2026-12-06 subject to final review of the coverage and volume trade-offs, now the default, `docs/adaptive-programs-phase4-rev4-proposal.md`** (catalog release 2 released 2026-12-05, migration `20261205231336`) | 13 slot specs (every length-plan addition slotted), generated Routines and length plans, 5,120-run report, the phase 4 review package (§7) | none | owner approves the 13 workouts |
| 5 Storage — **PREPARED, NOT APPLIED (2026-12-06):** `docs/adaptive-programs-phase5-storage.md`; home Routines inserted private; isolated access test 94/94 | `program_routine_variants`, `profiles.equipment`, the `workout_templates_select` extension, home variant rows inserted | new table, column and policy path; inserts only | owner approves applying |
| 6 Wiring — **DRAFTED against fixtures, activation off (2026-12-10):** `session-equipment.js` + `workout.html` seam, `ADAPTIVE_EQUIPMENT_GATE = false`. Variant selection (dumbbell minimum) is separate from per-exercise eligibility, so a bands-only home keeps band exercises; an adaptive session whose `SessionEquipment` fails to load fails closed. Built and tested, all off: `equipment-checklist.js` + Profile card (`PROFILE_EQUIPMENT_CHECKLIST = false`, writes `profiles.equipment` only after p5_2), `session-loader.js` (baseline / variant / blocked), Train today-only setup chips (URL + `localStorage`, never the profile). Real variant rows, `adaptive_variant` / `adaptive_entitled` and the equipment column need p5_1–p5_4, each separately approved | Train / workout load variants, today-only setup switch (designed with the length control and session chooser of the Training Experience Redesign, roadmap §10.17, so they are built once), Profile equipment checklist, Swap and picker gate (after the Swap ranking fix, roadmap §10.16c; one shared equipment-requirement source for the engine and the picker, so "Bodyweight" no longer implies no equipment, QA-09b); flag off except test account | none | owner merges (deploys) |
| 7 Validation | 5,120-run matrix (hard checks pass, triggers explained), device review weeks, one full workout per day count, normal paying member test, an end-to-end mobile workout and Swap UI test on a designated test account (outstanding since phase 3; never on a real member's account), flag-off rollback, production parity check | read-only | owner signs off |

Then: owner decides whether to enable for real home users. Bodyweight setup, Advanced level, Fat Loss,
and any merge or retirement of standalone Programs are separate decisions.

**Shared exercise suitability (roadmap §10.16, approved 2026-12-04).** The engine and Swap use one rule,
`exercise-core.js` `classifySuitability`. **Mandatory gates (owner, 2026-12-04):**
- **Phase 4:** every authored slot option and fallback passes `ProgramVariants.reviewSlots` with zero
  errors, enforced by a CI test over the authored slot data; phase 4 cannot exit otherwise. A related
  option (a different movement, e.g. a row for a pull-up without a bar) is a restructure listed in the
  review package for owner approval.
- **Phase 6:** before any user sees an adaptive Program, Swap and the picker filter by the person's own
  equipment (`canPerform` through Swap's `candidateFilter`), alongside the existing equipment-free
  restriction. The flag stays off until this is in place and tested. Prescription-aware swaps (rep range, rest, laterality, duration, progression,
resistance, intent) are recorded as §10.16b and are not part of this plan's phases until scheduled.

**Phase 4 status (2026-12-04, revision 3):** on the proposed 177-exercise catalog (catalog release 2,
`docs/adaptive-programs-catalog-release-2.md`, prepared, not applied): the new rows in the home slots,
chin-up selection by ability with a loop band for the assisted version, demand-based rest defaults,
tempo-aware durations, 5,120 matrix runs, the essentials-at-floor check, and before/after in the
review package §2. Revision 2's programming decisions were approved 2026-12-04.

**Phase 4 status (2026-12-04, revision 2 after owner review — see the review package §2–§3 and
`docs/adaptive-programs-catalog-proposal-2.md`): drafted for owner review, nothing published.** Revision 2
adds `ProgramVariants.adaptSession` (the length plan applied after equipment adaptation), the opt-in
detailed duration estimate, home rest periods, a 5-set limit for moved sets, the beginner ability rule for
chin-ups, and independent split, session-identity, ability, per-exercise and absolute-volume checks.
Revision 1 notes follow. The 13 home workouts are
authored in `benchmarks/muscle-gain-home.js` (slot specs → generated Routines, length plans and slot
maps), validated by `benchmarks/muscle-gain-home-matrix.js` (5,120 runs since catalog release 2; all hard checks pass at full
volume and with the beginner ramp) and locked by `muscle-gain-home.test.js`, which also enforces the
`reviewSlots` zero-error gate. The review package is `docs/adaptive-programs-phase4-review.md`
(generated; the test fails if it is stale). Engine refinements made for it, all inside `adapt` /
`adaptForEquipment`: a session never lists an exercise twice (a duplicate option moves its sets instead);
a `move_sets` fallback can carry an authored alternative (`else`) and skip reason (`reason`) for lengths
where its target lift is absent, and `reviewSlots` classifies that alternative too; a beginner option the
person can't do falls back to the exercise as written before any other option; and sets the engine moved
give way first when a session runs long (programmed work is still never cut, only flagged). Phase 4
exits when Effi approves the 13 workouts and the decisions in the package's §2.

## 9. Questions for review

1. Is a separate `program_routine_variants` table the right way to keep the `(program_id, session_key)`
   contract and every `.maybeSingle()` reader intact?
2. Is applying `adapt` **after** `workout-duration.build` sound, given length plans reference exercise
   ids, and is the re-estimate / `fits:false` rule sufficient?
3. Is a code-level requirement table (fail closed) adequate for the pilot, before a catalog column?
4. Is the evaluation in §7 (effective volume with secondary muscles at 0.5, coverage, recovery,
   difficulty, duration; 80% as a review trigger) a sound way to compare home with the gym baseline?
6. Does anything in the pilot design block the continuous-personalization requirements (§3.8)?
5. Any reader of `program_routines`, `workouts` or `progression.js` that the variant path could break,
   including setting `template_id` on variant Program launches?
