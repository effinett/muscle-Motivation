# Custom Workouts — Pre-Fill & Progression Refinement
## Final Implementation Specification

Status: **Approved** (2026-06-26). This document is the source of truth for the
pre-fill + double-progression/deload pass.

**Scope:** `progression.js`, `workout.html` (3 set-seeding seams + validation),
`progression.test.js`, this doc.

**Out of scope this pass:** equipment-aware increments, warm-up support,
`exercise_id` migration (sequenced to the next pass), per-set/pyramid logic, and
any change to purchased programs, dashboard launch, resume/discard, or workout
history.

---

## 1. Schema / Database changes

**None in this pass.** `workout_sets.weight_lbs` (nullable) and
`workout_sets.reps` (nullable) already support pre-filled weight + blank reps.

**`exercise_id` capture — sequenced to the NEXT pass, not this one** (approved).
Pre-specified for that pass:

> Add nullable `workout_exercises.exercise_id uuid` (FK → `public.exercises(id)`,
> `ON DELETE SET NULL`); add optional `exercise_id` to template/program exercise
> JSON; populate from the picked library item at write time; **keep progression
> matching by name** for now; switch the progression join to ID in a later pass.
> Free-text customs remain name-only until promoted.

---

## 2. Progression engine changes (`progression.js`)

`analyze()` output contract:

| Field | Behavior |
|---|---|
| `recommendedWeight` | number \| null — the value to pre-fill. `hold`→base; `increase`→`roundWeight(base+inc)`; `start`→`programmedWeight` or `null`. **Never lowered by a deload.** |
| `recommendedReps` | number — target reps (display only; not pre-filled) |
| `recommendedSets` | number ≥ 1 — number of sets to pre-create |
| `action` | `'start' \| 'increase' \| 'hold' \| 'incomplete'` — `'reduce'` removed |
| `deloadSuggested` | boolean — advisory only; offers an optional lighter session for this exercise |
| `deloadWeight` | number \| null — suggested lower weight if user accepts (`≈ round(0.9×base)`, `< base`); only when `deloadSuggested` |
| `deloadReason` | `'decline' \| null` |
| `plateau` | boolean — see §2a; only ever `true` when `action==='hold'` |
| `goalRange`, `lastPerformance`, `coachNote`, `hasHistory`, `equipment` | unchanged |

**Removed:** the single-session "severe miss → auto-reduce ~10%" branch. Any
working set below the floor now → `hold` (`recommendedWeight = base`,
`recommendedReps = low`). Weight only ever decreases via an **accepted** deload.

**Deload / lighter session:** see §2a. The old single-session "regression"
(>10% est-1RM drop) and 3-session "stall" triggers were removed 2026-11-30.
`deloadWeight = roundWeight(base × 0.9)`; if `≥ base`, use `base − increment`;
floor 0; assisted → `base + increment` (more assist); `null` for bodyweight.

### 2a. Plateau & lighter session (owner rule 2026-11-30)

A plateau means the user has had enough chances to progress at this load.

- **Comparable workouts.** Completed working sets at the same load, same
  working-set count and the same **saved** prescribed rep range. Walking newest
  → oldest, the run ends at the first workout that differs (weight increase,
  lower assist, set-count change, range change, mixed loads), so a move-up
  always starts a fresh baseline. A harder variation is a different exercise
  with its own history. Warm-ups are excluded; an incomplete workout (fewer
  working sets than the target) is skipped, not counted.
- **Progress = total reps** across those working sets. More total reps counts
  even when the top set is unchanged; reps shifting between sets with a flat
  total is a hold.
- **Baseline + three chances.** Plateau needs ≥ 4 comparable workouts. The
  baseline is the best total in the run (a new best becomes the new baseline);
  the three or more workouts after it must not beat it, and baseline → newest
  must span ≥ 14 **training** days.
- **Training date.** The clock is `workouts.date` (the day trained, so
  backdated workouts count on the day trained), read through the shared
  `Progression.trainingDay()`. A missing date anywhere from the baseline on →
  no verdict.
- **Saved target.** `workout_exercises.reps_low` / `reps_high` (migration
  `20261201041040`, applied 2026-12-01; nullable, no backfill) hold the range the workout's Goal
  row displayed when the exercise was added: the Program or template
  prescription (after accepted step-ups), or the 8–12 default shown for a
  hand-added exercise. With no Goal row (progression engine unavailable) both
  stay NULL. A swap keeps the slot's range; resume reads the saved range first.
  Both screens read it (`repsLow` / `repsHigh` on each session) and
  workout-complete uses today's saved range as the current prescription.
- **Set count (2026-11-30 review).** Each workout is compared at the set count
  it was PRESCRIBED, saved as `workout_exercises.target_sets` (the session's
  count after any workout-length override; NULL for hand-added exercises and
  legacy rows) and read as `session.targetSets`. With a saved count: a
  different count than today's starts a fresh baseline, fewer completed sets
  than its own count is an unfinished workout and is skipped, more sets than
  prescribed ends the run. With no saved count, a set count that differs from
  today's target ends the run (cautious: a completed shorter prescription must
  never be skipped to reach older history). Resume and the completion screen
  use today's saved count as the target, so a fully completed 30-min session
  gets normal advice rather than being judged against the template.
- **One load (2026-11-30 review).** Plateau and the lighter session apply only
  when the qualifying run's load equals the load today's recommendation comes
  from (`detectPlateau().load === base`). If history ordering makes them
  differ (e.g. a workout trained earlier but saved later at another weight),
  the normal advice stands, so a lighter session is never computed from a load
  the decline wasn't measured at.
- **Incomplete evidence → normal advice.** A workout without a saved rep range
  (every legacy workout) cannot be proven comparable. The plateau history is
  cut at the first LOGGED workout with no saved target
  (`Progression.cutAtMissingTarget`) before the load-policy filter and the
  incomplete-workout skip, so a newer unknown-target workout can never be
  stepped over to build a plateau from older records.
- **Release order.** Apply the additive migration first, then deploy the app.
- **Schema transition.** Both pages also work against the old schema (app
  first by mistake, or the REST API's schema cache not yet reloaded). Only an
  error naming `reps_low`, `reps_high` or `target_sets` as unknown — `PGRST204` (payload
  rejected against the schema cache before anything runs) or `42703`
  (rejected while Postgres parses the statement) — switches that page to the
  old column set for the session: reads re-run without the columns, and an
  insert is retried once without them, so each exercise row is created once.
  Permission, network, constraint and other-column errors keep their existing
  handling and are never retried. With no saved range, both screens give the
  normal progression advice.
- **Only on hold.** An `increase` (or `start` / `incomplete`) never shows
  Plateau or Deload. Plateau never changes the numbers.
- **Stalled ≠ declining.** Flat history stays a plateau however long it lasts
  and never suggests a deload. `deloadSuggested` (`deloadReason='decline'`)
  only when the plateau rule is met AND the two latest comparable workouts each
  fell below `repsLow` on at least half their working sets AND an earlier
  workout in the run met `repsLow` on every working set. Optional, scoped to
  that exercise, never applied automatically.
- **Tracking modes.** Rep-tracked only, and only when the caller says so
  (`unit: 'reps'` or a rep `trackingType`). Timed, distance, custom/unresolved
  exercises and callers without tracking metadata keep `plateau` off.
- **Shared history selection.** `Progression.selectPlateauHistory()`: ordered
  by training date (then save time), every workout trained within 42 days of
  the newest, capped at 40. `workout.html` runs it over workout metadata to
  fetch sets (+14 days of margin) and passes `plateauHistory`;
  `workout-complete.html` passes all saved history and the engine applies the
  same selection, so both screens agree.
- **Copy.** Plateau appends: "Plateau: your last N workouts (over D days)
  haven't beaten your best of T total reps at this weight." Lighter session:
  "You fell below L reps on at least half your sets two workouts in a row.
  Optional: do a lighter session on this exercise — about X lb — then rebuild."

**Unchanged:** double-progression gate (`minReps ≥ high` → increase, reset to
`low`), in-range hold + rep nudges, `incomplete` branch (completed < target →
hold, keep target count; amended 2026-12-17 below), most-common/heavier-tie base selection, nearest-5
rounding, bodyweight handling.

---

## 3. Workout UI behavior (`workout.html`) — pre-fill

Pre-fill runs **only when sets are first created**, in all three seams:
`startProgramSession`, `startTemplateSession`, manual `selectExercise`/`addSet`.

Per created set: `weight_lbs = analyze().recommendedWeight` (may be `null`),
`reps = null`, `completed = false`, `is_warmup = false`. Set count =
`analyze().recommendedSets`.

- Source of truth = `analyze().recommendedWeight`, not `loadLastPerf.last_weight`
  (makes inputs match the "Today" rec row).
- Reps always blank. Weight is the plan; reps are the measured result.
- Manual `addSet`: first set → `recommendedWeight`; additional sets → copy the
  previous set's current **weight only**, reps blank.
- Mid-workout weight edit does NOT change sibling sets (no propagation).
- Deload: when `deloadSuggested`, show a `Deload?` badge + "Drop to {deloadWeight}".
  Pre-filled weights stay at current weight; accepting applies `deloadWeight` to
  **weights only** (reps stay blank), one tap, never automatic.
- First-time / no recommendation → weight blank + placeholder; never a guess.
- Bodyweight (`recommendedWeight = null`) → weight blank.

---

## 4. Resume behavior

`loadExercisesForWorkout()` renders stored set values verbatim and applies **no**
pre-fill. Pre-fill lives exclusively in the create seams. `applyTemplateRanges()`
still restores `reps_low/high` for display only. Resuming preserves exactly what
the user entered, including blanks.

---

## 5. Validation rules

- A set counts as a working/completed set only if `reps` is a number > 0.
- Completion guard (`toggleSet`): marking complete requires `reps > 0`; otherwise
  block with a toast and leave it incomplete. Weight is not required (bodyweight).
- Clearing reps on a completed set auto-reverts that set to incomplete (no
  checked-but-uncounted sets).
- `recommendedSets` clamped to ≥ 1.
- Pre-filled-but-untouched sets (weight present, reps blank) never enter history
  or PRs.

**Reference session — load policy (Phase 4.3.9B, 2026-11-03).** A caller may
pass `load` (`Progression.loadPolicy({ noLoad, isBodyweight, trackingType })`,
from catalog metadata, never the name). analyze() then progresses from the
newest *valid* session instead of always `history[0]`
(`Progression.referenceHistory`; the stored history is never modified):

| Policy | When | Valid reference sessions | 0 lb means |
|---|---|---|---|
| `none` | equipment-free Program exercise (Bodyweight Foundations) | sessions with no external load | bodyweight |
| `required` | catalog `weight_reps`, not bodyweight-capable | sessions with a recorded weight (blank never counts) | a recorded 0 (legitimate, e.g. calf raises) |
| `optional` | catalog `is_bodyweight` | recorded-weight sessions beat blank ones; all-blank history still counts | bodyweight (no "+5 lb") |
| `unknown` | custom / legacy / unresolved | as `optional` | its stored value |

Every policy skips a session with no working sets (a skipped exercise), and
every policy except `none` skips sessions logged inside an equipment-free
Program (`session.equipmentFree`). Plateau, deload and established set count
read the same filtered sessions, so they compare like with like (plateau over
its own deeper selection, §2a). **No `load` →
byte-identical to before.**

**"Hold the top" wording — `noLoadNote` (4.3.9-L, 2026-11-17).** A caller may
pass `noLoadNote: true` for a catalog `is_bodyweight` row tracked as
`bodyweight_reps` or `time` with no weight entered today, in any Program. With
tracking metadata present and no load in the session analyze() reads, the
coach note uses the no-load wording ("You hit the top of the range on every set.
Hold N and keep your form solid.") and never says "beyond", "add load" or
"harder variation". It changes words only: numbers, actions, `equipment` and the
weight input are untouched, and a loaded session keeps every piece of weight
advice. **No `noLoadNote` → byte-identical to before.**

**Deeper baseline.** `workout.html` keeps its 6-session window (what set count
reads; plateau and deload read the six-week selection in §2a). When no session in it can anchor the policy
(`Progression.needsDeeperBaseline`), one extra read scans older sessions —
bounded by `HISTORY_BASELINE_LOOKBACK` (120 sessions of metadata; reps-bearing
sets only; equipment-free Program sessions skipped for gym policies) — and
appends the newest anchor (`Progression.findBaseline`). No extra read happens
when the window already has an anchor. `workout-complete.html` already reads
all prior sessions.

---

## 6. Edge cases

| Case | Behavior |
|---|---|
| No history, no programmed weight | Weight blank + placeholder; reps blank |
| Bodyweight exercise | Weight blank; reps blank; set count still pre-created |
| Increase lands on unloadable number | Pre-fill rounded value; user edits once |
| `deloadSuggested` | Weight held; badge + one-tap drop to `deloadWeight` |
| Last session incomplete (completed < the set count THAT session prescribed; legacy rows with no saved target: < today's target) | `hold`, keep today's target set count |
| Last session pyramided/mixed weights | Engine uses most-common/heavier base |
| Below floor, single session | `hold` (no auto-reduce) |
| Resume in-progress workout | No pre-fill, no overwrite |
| Same exercise twice in one workout | Each instance pre-fills from name history |
| Edit Set 1 weight | Sets 2–3 unchanged |
| Reps entered then cleared on a completed set | Set reverts to incomplete |
| Program exercise with no stored weight | First-time → blank |
| Bodyweight Foundations session of a gym exercise | Gym workouts keep progressing from the last weighted session |
| Blank weight on a `weight_reps` lift | Ignored as a reference; no weighted history → first-time state, never "BW" |
| Exercise skipped (sets created, nothing logged) | Ignored; previous guidance stays |
| 0 lb on a bodyweight-capable exercise | Treated as bodyweight; never "+5 lb" |

---

## 7. Documented limitations

1. Straight working sets only — pyramid/ramp/drop sets logged manually are not
   progressed accurately.
2. No warm-up support — all logged sets treated as working sets.
3. Increment rounding is nearest-5 lb — `increase` recs may need a manual edit on
   machines/cables/fixed dumbbells. (`hold` is always exact.)
4. History matched by `exercise_name` until the ID migration — renames/typos split
   history.
5. Bodyweight + added load not modeled.
6. Timed holds (planks as "reps" = seconds) — double progression not meaningful.

---

## 8. Test plan

**Engine unit tests (`progression.test.js`):**
- Increase: all sets at top → `increase`, weight `base+inc`, reps reset to `low`.
- In-range: hold, reps nudge toward top.
- Below floor, single session: `hold`, `recommendedWeight === base` (regression
  test for removed auto-reduce).
- One bad session or 3 flat sessions → no deload, no plateau.
- No deload or plateau on increase.
- Plateau / lighter-session scenarios (§2a) live in `plateau.test.js`.
- No history → `start`, `recommendedWeight = null`.
- `recommendedSets`: programmed → established(≥2 sessions) → default 3.
- Update the old "reps below floor → reduce" test to expect `hold`.

**Manual UI checklist:**
- Pre-fill weights to recommendation, reps blank, correct set count.
- First-time / bodyweight → weight blank.
- Check a set with blank reps → blocked.
- Clear reps on a checked set → reverts to incomplete.
- Edit Set 1 weight → Sets 2–3 unchanged.
- Deload-suggested → weight held; one-tap drop applies to weights only.
- Resume → values preserved.
- Finish → only sets with reps contribute to history/PRs.
- Regression spot-check: program launch, dashboard launch, discard, history.

---

## Amendment 2026-12-17 — judge the last session by its own prescription

Owner-approved (PR #179 handoff 2026-12-17). `analyze()` decides whether the last
session was finished by comparing its completed sets with **the set count that
session prescribed** (`workout_exercises.target_sets`, carried as
`history[i].targetSets`), not with today's target. A 4.3.9G length choice can
prescribe 2 sets one day and 4 the next; a finished 2-set day at the top of the
range now earns the normal increase, and today keeps its own 4-set prescription.

- **Legacy rows** (no saved target) keep the previous rule: today's target is the
  bar. Completeness is never inferred without the saved prescription.
- **Longer → shorter:** 3 of 4 prescribed is unfinished even if today asks for 3.
- **Unchanged:** the progression strategy (double progression, rep nudges), load
  steps, the plateau/decline rules (which already read saved targets), set-count
  resolution and the duration model. No sets are added.
- **Parity:** across 200,000 seeded inputs the result differs from the previous
  engine only when the newest session's saved target differs from today's.
  Tests: `progression-historical-prescription.test.js`.

