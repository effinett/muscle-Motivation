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

### advanced_muscle

| days | plan | Chest | Back | Shoulders | Quads | Hamstrings | Glutes | Biceps | Triceps | Calves | Core | session min | equipment |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | current | 5.5 (1×) | 8.5 (1×) | 4.5 (1×) | 6.5 (1×) | 4.5 (1×) | 5.5 (0.5×) | 5 (0.5×) | 5.8 (1×) | 3.5 (1×) | 3 (1×) | 50/46/43/39 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 2 | proposed | 7 (2×) | 8.5 (2×) | 6 (2×) | 7 (2×) | 9 (2×) | 6.5 (0×) | 5.5 (1×) | 7 (1×) | – | 3 (1×) | 55/53 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 3 | current | 8.3 (1.5×) | 12.8 (1.5×) | 6.8 (1.5×) | 9.8 (1.5×) | 6.8 (1.5×) | 8.3 (0.75×) | 7.5 (0.75×) | 8.6 (1.5×) | 5.3 (1.5×) | 4.5 (1.5×) | 50/46/43/39 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 3 | proposed | 10 (3×) | 14.5 (3×) | 9 (3×) | 10 (3×) | 9 (2×) | 11 (1×) | 8.5 (1×) | 8.5 (1×) | 3 (1×) | 4.5 (1×) | 55/53/46 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 4 | current | 11 (2×) | 17 (2×) | 9 (2×) | 13 (2×) | 9 (2×) | 11 (1×) | 10 (1×) | 11.5 (2×) | 7 (2×) | 6 (2×) | 50/46/43/39 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 4 | proposed | 11 (2×) | 17 (2×) | 9 (2×) | 13 (2×) | 9 (2×) | 11 (1×) | 10 (1×) | 11.5 (2×) | 7 (2×) | 6 (2×) | 50/46/43/39 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 5 | current | 13.8 (2.5×) | 21.3 (2.5×) | 11.3 (2.5×) | 16.3 (2.5×) | 11.3 (2.5×) | 13.8 (1.25×) | 12.5 (1.25×) | 14.4 (2.5×) | 8.8 (2.5×) | 7.5 (2.5×) | 50/46/43/39 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 5 | proposed | 12.5 (2×) | 18.5 (2×) | 16 (3×) | 17 (2×) | 9 (2×) | 11.5 (1×) | 13.5 (1×) | 16 (2×) | 8 (2×) | 6 (2×) | 50/46/41/34/45 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 6 | current | 16.5 (3×) | 25.5 (3×) | 13.5 (3×) | 19.5 (3×) | 13.5 (3×) | 16.5 (1.5×) | 15 (1.5×) | 17.3 (3×) | 10.5 (3×) | 9 (3×) | 50/46/43/39 | Barbell, Bodyweight, Cable, Dumbbell, Machine |
| 6 | proposed | 15.5 (2×) | 21.5 (2×) | 19 (4×) | 17 (2×) | 12 (3×) | 13 (1×) | 18.5 (2×) | 19.5 (2×) | 8 (2×) | 6 (2×) | 41/44/46/41/34/45 | Barbell, Bodyweight, Cable, Dumbbell, Machine |

### advanced_home_strength

| days | plan | Chest | Back | Shoulders | Quads | Hamstrings | Glutes | Biceps | Triceps | Calves | Core | session min | equipment |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | current | 4.5 (0.5×) | 4.8 (1×) | 6.5 (1×) | 7 (1×) | 4.3 (1×) | 8.3 (1×) | 5 (1×) | 6.5 (1×) | – | 4.5 (1×) | 34/29/34/32 | Band, Bodyweight, Dumbbell |
| 2 | proposed | 7 (2×) | 8 (2×) | 7 (2×) | 7 (2×) | 7 (2×) | 7 (0×) | 7 (1×) | 8.5 (1×) | – | 4.5 (1×) | 41/40 | Band, Bodyweight, Dumbbell |
| 3 | current | 6.8 (0.75×) | 7.1 (1.5×) | 9.8 (1.5×) | 10.5 (1.5×) | 6.4 (1.5×) | 12.4 (1.5×) | 7.5 (1.5×) | 9.8 (1.5×) | – | 6.8 (1.5×) | 34/29/34/32 | Band, Bodyweight, Dumbbell |
| 3 | proposed | 11 (3×) | 13.5 (3×) | 15 (3×) | 11 (3×) | 7 (2×) | 12 (1×) | 9 (1×) | 12 (1×) | – | 7.5 (2×) | 41/40/43 | Band, Bodyweight, Dumbbell |
| 4 | current | 9 (1×) | 9.5 (2×) | 13 (2×) | 14 (2×) | 8.5 (2×) | 16.5 (2×) | 10 (2×) | 13 (2×) | – | 9 (2×) | 34/29/34/32 | Band, Bodyweight, Dumbbell |
| 4 | proposed | 9 (1×) | 9.5 (2×) | 13 (2×) | 14 (2×) | 8.5 (2×) | 16.5 (2×) | 10 (2×) | 13 (2×) | – | 9 (2×) | 34/29/34/32 | Band, Bodyweight, Dumbbell |
| 5 | current | 11.3 (1.25×) | 11.9 (2.5×) | 16.3 (2.5×) | 17.5 (2.5×) | 10.6 (2.5×) | 20.6 (2.5×) | 12.5 (2.5×) | 16.3 (2.5×) | – | 11.3 (2.5×) | 34/29/34/32 | Band, Bodyweight, Dumbbell |
| 5 | proposed | 13 (2×) | 16 (2×) | 24 (3×) | 17 (2×) | 9 (2×) | 19 (2×) | 12 (2×) | 15 (2×) | – | 10.5 (2×) | 34/29/33/28/34 | Band, Bodyweight, Dumbbell |
| 6 | current | 13.5 (1.5×) | 14.3 (3×) | 19.5 (3×) | 21 (3×) | 12.8 (3×) | 24.8 (3×) | 15 (3×) | 19.5 (3×) | – | 13.5 (3×) | 34/29/34/32 | Band, Bodyweight, Dumbbell |
| 6 | proposed | 13 (2×) | 24.5 (2×) | 35 (4×) | 17 (2×) | 10 (2×) | 22.5 (2×) | 16 (2×) | 19 (2×) | – | 9 (2×) | 35/35/37/33/28/34 | Band, Bodyweight, Dumbbell |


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

1. Owner fitness sign-off on §3, including the shoulder and arm volume findings. If any Routine
   changes, prepare a guarded data migration that edits only the private split Routines.
2. Get the read-only production check (§2).
3. Write a guarded publish migration for the Advanced Muscle split Routines. Advanced Home Strength
   stays a hidden draft until its own publish. The REPLAY and fingerprint pattern is the same as
   release 4's.
4. Only then, make #143's `schedules.js` change (Advanced Muscle first). Update
   `advanced-day-splits.test.js` to pin the new live map. The activation guard then passes because
   the publish migration exists.
5. Copy for the remap (§4) and a QA pass at 2, 3, 5 and 6 days on a synthetic account.
