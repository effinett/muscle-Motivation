# Advanced day splits (#143) — selective review, NOT activated (owner round 4 WP8, 2026-12-17)

**Status: review only. Live behaviour is unchanged.** `schedules.js` is not modified. #143 is not merged
wholesale, and its migration (`20261125200034`, already applied in production) is not replayed. Nothing
is published or activated.

## 1. What exists

- **Programs.** `advanced_muscle` (published 2026-11-18, membership access) and `advanced_home_strength`
  (hidden draft). Each has the four approved Upper/Lower sessions (`20261118005437`, sort 1–4).
- **The 18 split Routines** (`20261125200034`, applied). Nine per Program: `full_a/b/c`, `push_a`,
  `pull_a`, `legs_a`, `push_b`, `pull_b`, `legs_b`, linked through `program_routines` at sort 5–13. All
  18 are `is_platform=true, visibility='private'`. Advanced Home Strength uses only dumbbells, bands and
  bodyweight.
- **Live mapping.** Both Programs run `upper_a, lower_a, upper_b, lower_b` at every frequency. At 2
  days that is one rotation every two weeks.
- **#143's proposal:**
  - 2 days: Full Body A/B;
  - 3 days: A/B/C;
  - 4 days: unchanged Upper/Lower;
  - 5 days: Upper/Lower plus Push/Pull/Legs B;
  - 6 days: Push/Pull/Legs A and B.

## 2. Why it cannot ship as written (blocker)

`workout.html` `loadProgramSession` reads the Routine through `workout_templates!inner(...)`. The read
policy `workout_templates_select` admits an entitled member to a platform Routine **only if it is
published**. The 18 split Routines are private. Mapping a split key would therefore leave a member at 2,
3, 5 or 6 days with a session that does not load. The 4-day list is safe.

`advanced-day-splits.test.js` pins this. It fails if a split key enters the live map while no applied
migration publishes those Routines.

**Production check needed (read-only, no customer data), to request from ChatGPT before activation.**
For the 18 Routine ids in `20261125200034`, read `id, visibility, is_platform, updated_at` from
`workout_templates`. For the two Program ids, read `program_routines` (`session_key, routine_id,
sort_order`). This confirms that nothing was published or relinked outside migrations.

## 3. Fitness review

Reproduce with `node benchmarks/advanced-day-splits-review.js`. Inputs are the applied migration
text and the in-repo exercise catalog only.

How the tables are built:

- **Weekly sets per muscle group.** Primary muscle = 1 set; each secondary muscle = 0.5. Catalog
  muscles are grouped as a coach counts volume (Upper Chest → Chest, Lats → Back, Rear Delts →
  Shoulders, Abs → Core).
- **The (n×) figure** counts the sessions per week that train the group as a primary target.
- **"current" at 2, 3, 5 and 6 days** is the live four-session rotation averaged per week.
- **Session minutes** = sets × (40 s of work + prescribed rest). This is an estimate, not
  `workout-duration.js`.
- **"corrected"** is the §6 proposal, applied in memory to the split Routines only.
- **"amended"** (Advanced Home Strength only) is "corrected" plus §7, a separate proposal for two approved
  sessions. It needs separate authorization and is never part of "corrected" or the live schedule.
- **Shoulder table:** direct = sets whose primary target is the delts (presses, raises); rear = rear-delt
  sets; indirect = 0.5 per set of horizontal pressing (the front delts share it), never from flyes.
  "Hinge pairs" = sessions with a hamstring-primary hinge (deadlift, RDL) on consecutive days if the week
  runs in order. That matters at 5–6 days, and at 2–3 days for a member who trains on consecutive days
  (the corrections also remove the 2–3 day pairs, owner review 2026-12-18).

### advanced_muscle

| days | plan | Chest | Back | Shoulders | Quads | Hamstrings | Glutes | Biceps | Triceps | Calves | Core | session min | equipment |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | current | 5.5 (1×) | 8.5 (1×) | 4.5 (1×) | 6.5 (1×) | 4.5 (1×) | 5.5 (0.5×) | 5 (0.5×) | 5.8 (1×) | 3.5 (1×) | 3 (1×) | 50/46/43/39 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 2 | proposed | 7 (2×) | 8.5 (2×) | 6 (2×) | 7 (2×) | 9 (2×) | 6.5 (0×) | 5.5 (1×) | 7 (1×) | – | 3 (1×) | 55/53 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 2 | corrected | 7 (2×) | 8.5 (2×) | 6 (2×) | 7 (2×) | 9 (2×) | 5 (0×) | 5.5 (1×) | 7 (1×) | 3 (1×) | 3 (1×) | 53/58 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 3 | current | 8.3 (1.5×) | 12.8 (1.5×) | 6.8 (1.5×) | 9.8 (1.5×) | 6.8 (1.5×) | 8.3 (0.75×) | 7.5 (0.75×) | 8.6 (1.5×) | 5.3 (1.5×) | 4.5 (1.5×) | 50/46/43/39 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 3 | proposed | 10 (3×) | 14.5 (3×) | 9 (3×) | 10 (3×) | 9 (2×) | 11 (1×) | 8.5 (1×) | 8.5 (1×) | 3 (1×) | 4.5 (1×) | 55/53/46 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 3 | corrected | 10 (3×) | 14.5 (3×) | 9 (3×) | 10 (3×) | 9 (2×) | 9.5 (1×) | 8.5 (1×) | 8.5 (1×) | 6 (2×) | 4.5 (1×) | 53/58/46 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 4 | current | 11 (2×) | 17 (2×) | 9 (2×) | 13 (2×) | 9 (2×) | 11 (1×) | 10 (1×) | 11.5 (2×) | 7 (2×) | 6 (2×) | 50/46/43/39 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 4 | proposed | 11 (2×) | 17 (2×) | 9 (2×) | 13 (2×) | 9 (2×) | 11 (1×) | 10 (1×) | 11.5 (2×) | 7 (2×) | 6 (2×) | 50/46/43/39 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 4 | corrected | 11 (2×) | 17 (2×) | 9 (2×) | 13 (2×) | 9 (2×) | 11 (1×) | 10 (1×) | 11.5 (2×) | 7 (2×) | 6 (2×) | 50/46/43/39 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 5 | current | 13.8 (2.5×) | 21.3 (2.5×) | 11.3 (2.5×) | 16.3 (2.5×) | 11.3 (2.5×) | 13.8 (1.25×) | 12.5 (1.25×) | 14.4 (2.5×) | 8.8 (2.5×) | 7.5 (2.5×) | 50/46/43/39 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 5 | proposed | 12.5 (2×) | 18.5 (2×) | 16 (3×) | 17 (2×) | 9 (2×) | 11.5 (1×) | 13.5 (1×) | 16 (2×) | 8 (2×) | 6 (2×) | 50/46/41/34/45 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 5 | corrected | 15.5 (2×) | 18.5 (2×) | 13.5 (3×) | 17 (2×) | 12 (2×) | 13 (1×) | 11.5 (1×) | 15 (2×) | 8 (2×) | 6 (2×) | 50/46/38/30/53 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 6 | current | 16.5 (3×) | 25.5 (3×) | 13.5 (3×) | 19.5 (3×) | 13.5 (3×) | 16.5 (1.5×) | 15 (1.5×) | 17.3 (3×) | 10.5 (3×) | 9 (3×) | 50/46/43/39 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 6 | proposed | 15.5 (2×) | 21.5 (2×) | 19 (4×) | 17 (2×) | 12 (3×) | 13 (1×) | 18.5 (2×) | 19.5 (2×) | 8 (2×) | 6 (2×) | 41/44/46/41/34/45 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 6 | corrected | 21.5 (2×) | 23 (2×) | 16.5 (4×) | 17 (2×) | 12 (2×) | 13 (1×) | 16 (2×) | 16.5 (2×) | 8 (2×) | 6 (2×) | 43/36/46/38/30/53 | Barbell, Bodyweight, Cable, Dumbbell, Machine |

Shoulders, sets per week (direct presses/raises · rear delts · indirect from pressing at 0.5) and back-to-back hamstring hinge days:

| days | proposed direct / rear / indirect | proposed hinge pairs | corrected direct / rear / indirect | corrected hinge pairs |
|---|---|---|---|---|
| 2 | 6 / 0 / 3.5 | 1 | 6 / 0 / 3.5 | 0 |
| 3 | 9 / 0 / 5 | 1 | 9 / 0 / 5 | 0 |
| 4 | 6 / 3 / 4 | 0 | 6 / 3 / 4 | 0 |
| 5 | 13 / 3 / 5.5 | 0 | 9 / 3 / 7 | 0 |
| 6 | 13 / 6 / 7 | 1 | 9 / 6 / 8.5 | 0 |

### advanced_home_strength

| days | plan | Chest | Back | Shoulders | Quads | Hamstrings | Glutes | Biceps | Triceps | Calves | Core | session min | equipment |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | current | 4.5 (0.5×) | 4.8 (1×) | 6.5 (1×) | 7 (1×) | 4.3 (1×) | 8.3 (1×) | 5 (1×) | 6.5 (1×) | – | 4.5 (1×) | 34/29/34/32 | Band, Bodyweight, Dumbbell |
| 2 | proposed | 7 (2×) | 8 (2×) | 7 (2×) | 7 (2×) | 7 (2×) | 7 (0×) | 7 (1×) | 8.5 (1×) | – | 4.5 (1×) | 41/40 | Band, Bodyweight, Dumbbell |
| 2 | corrected | 7 (2×) | 8 (2×) | 7 (2×) | 7 (2×) | 7 (2×) | 7 (0×) | 7 (1×) | 8.5 (1×) | 3 (1×) | 3 (1×) | 41/44 | Band, Bodyweight, Dumbbell |
| 2 | amended | 7 (2×) | 8 (2×) | 7 (2×) | 7 (2×) | 7 (2×) | 7 (0×) | 7 (1×) | 8.5 (1×) | 3 (1×) | 3 (1×) | 41/44 | Band, Bodyweight, Dumbbell |
| 3 | current | 6.8 (0.75×) | 7.1 (1.5×) | 9.8 (1.5×) | 10.5 (1.5×) | 6.4 (1.5×) | 12.4 (1.5×) | 7.5 (1.5×) | 9.8 (1.5×) | – | 6.8 (1.5×) | 34/29/34/32 | Band, Bodyweight, Dumbbell |
| 3 | proposed | 11 (3×) | 13.5 (3×) | 15 (3×) | 11 (3×) | 7 (2×) | 12 (1×) | 9 (1×) | 12 (1×) | – | 7.5 (2×) | 41/40/43 | Band, Bodyweight, Dumbbell |
| 3 | corrected | 11 (3×) | 13.5 (3×) | 15 (3×) | 11 (3×) | 7 (2×) | 12 (1×) | 9 (1×) | 12 (1×) | 6 (2×) | 6 (2×) | 41/44/48 | Band, Bodyweight, Dumbbell |
| 3 | amended | 11 (3×) | 13.5 (3×) | 15 (3×) | 11 (3×) | 7 (2×) | 12 (1×) | 9 (1×) | 12 (1×) | 6 (2×) | 6 (2×) | 41/44/48 | Band, Bodyweight, Dumbbell |
| 4 | current | 9 (1×) | 9.5 (2×) | 13 (2×) | 14 (2×) | 8.5 (2×) | 16.5 (2×) | 10 (2×) | 13 (2×) | – | 9 (2×) | 34/29/34/32 | Band, Bodyweight, Dumbbell |
| 4 | proposed | 9 (1×) | 9.5 (2×) | 13 (2×) | 14 (2×) | 8.5 (2×) | 16.5 (2×) | 10 (2×) | 13 (2×) | – | 9 (2×) | 34/29/34/32 | Band, Bodyweight, Dumbbell |
| 4 | corrected | 9 (1×) | 9.5 (2×) | 13 (2×) | 14 (2×) | 8.5 (2×) | 16.5 (2×) | 10 (2×) | 13 (2×) | – | 9 (2×) | 34/29/34/32 | Band, Bodyweight, Dumbbell |
| 4 | amended | 9 (1×) | 9.5 (2×) | 13 (2×) | 14 (2×) | 8.5 (2×) | 16.5 (2×) | 10 (2×) | 13 (2×) | 6 (2×) | 9 (2×) | 34/34/34/36 | Band, Bodyweight, Dumbbell |
| 5 | current | 11.3 (1.25×) | 11.9 (2.5×) | 16.3 (2.5×) | 17.5 (2.5×) | 10.6 (2.5×) | 20.6 (2.5×) | 12.5 (2.5×) | 16.3 (2.5×) | – | 11.3 (2.5×) | 34/29/34/32 | Band, Bodyweight, Dumbbell |
| 5 | proposed | 13 (2×) | 16 (2×) | 24 (3×) | 17 (2×) | 9 (2×) | 19 (2×) | 12 (2×) | 15 (2×) | – | 10.5 (2×) | 34/29/33/28/34 | Band, Bodyweight, Dumbbell |
| 5 | corrected | 16 (2×) | 15 (2×) | 17 (3×) | 17 (2×) | 9 (2×) | 19 (2×) | 10 (2×) | 13.5 (2×) | 6 (2×) | 10.5 (2×) | 34/29/30/27/39 | Band, Bodyweight, Dumbbell |
| 5 | amended | 16 (2×) | 15 (2×) | 17 (3×) | 17 (2×) | 9 (2×) | 19 (2×) | 10 (2×) | 13.5 (2×) | 9 (3×) | 10.5 (2×) | 34/34/30/27/39 | Band, Bodyweight, Dumbbell |
| 6 | current | 13.5 (1.5×) | 14.3 (3×) | 19.5 (3×) | 21 (3×) | 12.8 (3×) | 24.8 (3×) | 15 (3×) | 19.5 (3×) | – | 13.5 (3×) | 34/29/34/32 | Band, Bodyweight, Dumbbell |
| 6 | proposed | 13 (2×) | 24.5 (2×) | 35 (4×) | 17 (2×) | 10 (2×) | 22.5 (2×) | 16 (2×) | 19 (2×) | – | 9 (2×) | 35/35/37/33/28/34 | Band, Bodyweight, Dumbbell |
| 6 | corrected | 19 (2×) | 22 (2×) | 24 (4×) | 17 (2×) | 10 (2×) | 22.5 (2×) | 12 (2×) | 17 (2×) | 9 (3×) | 9 (2×) | 36/28/41/30/27/39 | Band, Bodyweight, Dumbbell |
| 6 | amended | 19 (2×) | 22 (2×) | 24 (4×) | 17 (2×) | 10 (2×) | 22.5 (2×) | 12 (2×) | 17 (2×) | 9 (3×) | 9 (2×) | 36/28/41/30/27/39 | Band, Bodyweight, Dumbbell |

Shoulders, sets per week (direct presses/raises · rear delts · indirect from pressing at 0.5) and back-to-back hamstring hinge days:

| days | proposed direct / rear / indirect | proposed hinge pairs | corrected direct / rear / indirect | corrected hinge pairs |
|---|---|---|---|---|
| 2 | 7 / 0 / 3.5 | 1 | 7 / 0 / 3.5 | 0 |
| 3 | 10 / 3 / 5.5 | 1 | 10 / 3 / 5.5 | 0 |
| 4 | 10 / 3 / 3.5 | 0 | 10 / 3 / 3.5 | 0 |
| 5 | 12 / 10 / 5.5 | 0 | 7 / 8 / 5.5 | 0 |
| 6 | 20 / 13 / 5.5 | 0 | 14 / 8 / 7 | 0 |

unknown exercises: none
split Routine visibility: private (18 Routines)


### Assessment

| Criterion | Verdict |
|---|---|
| Weekly coverage | **Better at 2 and 3 days.** Live: most groups are trained once a week or less (0.5–1.5×). Proposed: chest, back, shoulders, quads and hamstrings ≥ 2× a week at every frequency (tested). |
| Frequency | 5 and 6 days: ~2× per group, the evidence-based target for hypertrophy. The live rotation at 5–6 days repeats sessions mid-week. |
| Volume and recovery | 2–4 days: in range for an advanced lifter. **Finding:** at 5–6 days Advanced Muscle's arms (18.5 biceps / 19.5 triceps weighted sets at 6 days) exceed chest (15.5). Home shoulders reach 24 (5 days) and 35 (6 days) weighted sets, 4× a week. That is high, and the cause is lateral raise / press stacking on top of rows. Recommend trimming one shoulder accessory per push day before activation. |
| Balance | Back ≥ chest at every frequency, which is good for shoulder health. Hamstrings 9–12 sets at 5–6 days are at the low end. Calves: none at 2 days (Advanced Muscle) and none at any frequency (Advanced Home Strength, live and proposed). Minor; owner call. |
| Duration | All sessions ≤ 55 min (tested ≤ 60). The 2–3-day full-body days are the longest (53–55 min for Advanced Muscle). |
| Experience | Advanced: compound-first, 4×5–8 main lifts, 3×8–12 accessories, consistent with §18. |
| Session identity | The 4-day keys and Routines are untouched. The new keys are distinct and stable. History (`workouts.session_key`) stays valid. Progression is keyed by exercise identity, not by session. |
| Existing finding (not changed) | The approved 4-day Advanced Home Strength trains chest as a primary target once a week (9 weighted sets). The test records it. |

## 4. Enrollment and remapping on activation

- **Entitlement and enrollment are not affected.** `program_routines_read_entitled` already covers the
  new links. No purchase, price or enrollment change is involved.
- **First page load after the `schedules.js` change ships.** `program-state.js` compares the stored
  `user_programs.schedule_keys` with the new list for each member on 2, 3, 5 or 6 days, then rewrites
  `schedule_keys` and `current_index`:
  - the same key is kept where it exists;
  - otherwise the stored index is applied modulo the new list.

  That is a write to member rows on first load. It is expected and harmless, but the member's next
  session may change, so the copy should say "your plan was updated". The 4-day members see no change.
  A rollback (reverting `schedules.js`) remaps back the same way.

## 5. Activation sequence (each step needs the owner's approval)

1. Owner fitness sign-off on §3 and the §6 correction proposal. If approved, prepare a guarded data
   migration that edits only the private split Routines named in §6. It must never edit an applied
   migration file or the four approved sessions. §7 (the approved sessions) is a separate decision with
   its own migration and approval.
2. Get the read-only production check (§2).
3. Write a guarded publish migration for the Advanced Muscle split Routines. Advanced Home Strength
   stays a hidden draft until its own publish. The REPLAY and fingerprint pattern is the same as
   release 4's.
4. Only then, make #143's `schedules.js` change (Advanced Muscle first). Update
   `advanced-day-splits.test.js` to pin the new live map. The activation guard then passes because
   the publish migration exists.
5. Copy for the remap (§4) and a QA pass at 2, 3, 5 and 6 days on a synthetic account.

## 6. Correction proposal (owner corrections 2026-12-17) — synthetic, reviewable, NOT applied

`CORRECTIONS` in `benchmarks/advanced-day-splits-review.js` is data. The review applies it in memory to the
private split Routines and reports the "corrected" rows above. Nothing is written, published or scheduled.
No applied migration and no approved session changes. `schedules.js` is unchanged. Every new row is an
existing catalog exercise, found by name with its catalog id.

| Program · session | Change | Why |
|---|---|---|
| Advanced Muscle · Pull A | Conventional Deadlift 3 → Seated Cable Row 3×8–12; Hammer Curl 2 removed | **Recovery:** the deadlift sat the day before Legs A's Romanian deadlift at 6 days. **Arms:** rows already load biceps |
| Advanced Muscle · Legs B | + Romanian Deadlift 3×8–10 after Hip Thrust | Hamstrings keep two hinge days a week, three days apart (12 weighted sets, 2×) |
| Advanced Muscle · Push A | Rope Pushdown 2 → Pec Deck 3×10–15 | **Arm/chest balance:** at 6 days biceps 18.5 and triceps 19.5 exceeded chest 15.5; now chest 21.5, biceps 16, triceps 16.5 |
| Advanced Muscle · Push B | Machine Shoulder Press 3 → Machine Chest Press 3×8–12; Lateral Raise 4 → 3; Overhead Cable Triceps Extension 3 → 2 | **Direct shoulder work** at 5–6 days: 13 → 9 sets. The front delts still get 7–8.5 indirect sets from pressing |
| Advanced Muscle · Pull B | Cable Curl 2 removed | Arm volume |
| Advanced Muscle · Full B | + Standing Calf Raise 3×10–15 | **2–3 day coverage:** calves at 2 days (none before) and twice a week at 3 days; Full B is 58 min |
| Home · Push A | Lateral Raise 4 → 3; Triceps Kickback 2 → Dumbbell Floor Press 3×8–12 | Shoulders 24 / 35 weighted sets at 5 / 6 days → 17 / 24 (direct 12 / 20 → 7 / 14). Chest takes the freed sets (13 → 19 at 6 days) |
| Home · Push B | Arnold Press 3 → Dumbbell Fly 3×10–15; Front Raise 2 removed | Pike push-up already presses overhead. Front raises duplicate indirect front-delt work |
| Home · Pull A | Band Pull-Apart 3 and Hammer Curl 2 removed | Rear delts were 13 sets a week at 6 days; now 8, still on both pull days |
| Home · Pull B | Band Pull-Apart 4 → 2; Band Bicep Curl 2 removed | Same |
| Home · Legs A / Legs B | + Standing Dumbbell Calf Raise 3×12–20 / + Single-Leg Dumbbell Calf Raise 3×10–15 | **Home calf work:** none at any frequency before; now 6 sets, 2× a week at 6 days |
| Home · Full B / Full C | + Standing Dumbbell Calf Raise 3 / + Single-Leg Dumbbell Calf Raise 3 | Calves at 2 days (1×) and 3 days (2×); sessions 44 and 48 min |
| Advanced Muscle · Full A *(2026-12-18)* | Romanian Deadlift 3 → Lying Leg Curl 3×10–12 | **2–3 day recovery:** Full A and Full B both had a heavy hamstring hinge, back to back for a member who trains on consecutive days. Full B keeps the deadlift; hamstrings stay 9 sets, 2× |
| Home · Full B *(2026-12-18)* | Single-Leg Romanian Deadlift 3 → Hamstring Walkout 3×8–12 | Same: Full A keeps the dumbbell RDL; hamstrings stay 7 sets, 2×. The walkout needs no equipment |
| Home · Pull B *(2026-12-18)* | + Standing Dumbbell Calf Raise 3×12–20 at the end | **5-day calves:** Legs B was the only calf day at 5 days (Lower A is approved). Now 2× at 5 days and 3× (9 sets) at 6 days; Pull B is 27 min |

**Tested** (`advanced-day-splits.test.js`):
- data only, with the approved sessions and the 4-day week unchanged;
- catalog ids, and equipment for home;
- direct shoulder volume lower at 5–6 days, with rear delts still trained;
- chest ≥ each arm at 5–6 days;
- no back-to-back hamstring hinge at 2, 3, 5 or 6 days (and none across the 2–3 day week boundary);
- home calves at 2, 3, 5 and 6 days, twice a week at 3, 5 and 6;
- the approved-session amendments (§7) apart from `corrected`, with the 4-day week unchanged;
- the coverage floor, and every session ≤ 60 min.

**Recorded 2026-12-17, now proposed (owner review 2026-12-18):**
- 5-day home calves once a week → twice (Pull B, above).
- 2–3 day hinges back to back → none (Full A / Full B, above).
- No calves in the approved 4-day home week → §7, which needs separate authorization.

**Still recorded, not changed:** the approved 4-day home week trains chest as a primary target once a week.

The home calf raises are already in the dumbbell pool (`exercise-requirements.js`).

## 7. Approved-session amendment (owner review 2026-12-18) — SEPARATE AUTHORIZATION REQUIRED, NOT applied

`APPROVED_AMENDMENTS` in `benchmarks/advanced-day-splits-review.js` edits two of the four **approved** sessions,
which are today's live 4-day week. It is reported only as the "amended" rows, never as "corrected". The live
schedule, the approved Routines and every applied migration stay as they are. Accepting §6 does not accept this.

| Program · session | Change | Why |
|---|---|---|
| Home · Lower A | + Standing Dumbbell Calf Raise 3×12–20 after Single-Leg Glute Bridge | The approved 4-day home week has no calf work. Lower A becomes 34 min |
| Home · Lower B | + Single-Leg Dumbbell Calf Raise 3×10–15 after Standing Hip Abduction | Calves 2× (6 sets) at 4 days; Lower B becomes 36 min |

With §6, this also makes 5-day home calves 3× (9 sets), because Lower A runs at 5 days.

Advanced Home Strength is a hidden draft in the applied migrations. If production matches, no member is
prescribed these sessions today. A targeted read must confirm this, and the change would reach members only
when the Program is published (`docs/advanced-routines-s7-migration-plan.md` §6). It would need its own guarded
data migration for the two approved Routines (never an edit of an applied file) and its own approval to apply.
History is unaffected.

## 8. Migration plans (owner planning approval 2026-12-18) — PLANS ONLY, nothing drafted or applied

- §6 → `docs/advanced-routines-s6-migration-plan.md`. 15 private split Routines, per-row before/after fingerprints.
- §7 → `docs/advanced-routines-s7-migration-plan.md`. The two approved Home lower sessions, planned separately.

Each needs its own approval at every step, in this order: a targeted read-only production read of the named
rows only, SQL drafting, apply, isolated QA certification, publication, then the schedule switch (§6) or Program
publication (§7). Corrected after the independent review (#221 comment 7852566930): there is no production-wide
fingerprint and no member-table count, and preservation is shown by the synthetic harness
`benchmarks/test-s6s7-synthetic.sh`. The 4-day Home chest-frequency finding stays recorded and unchanged.
