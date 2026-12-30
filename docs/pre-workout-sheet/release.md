# Pre-workout sheet: release plan

Nothing here is approved or applied. Each merge, database change and rollback needs Effi's approval. Merging to `main` deploys.

## Recommended order

| Step | What | Before it |
|---|---|---|
| 1 | Merge **#243** (automatic closure) | Its second review. Merge `main` into it (conflicts in two files since #241) |
| 2 | Apply `workout_session_inactivity.sql` | #243 live. Rerun its test on PostgreSQL 17 |
| 3 | Apply `training_2_gym_length_versions.sql` | Your approval of the workouts. The app live today ignores it |
| 4 | Merge **#246** | Its review. Merge `main` into it using the resolution below, then a green `verify` |
| 5 | Apply `training_2_length_plans_live.sql` | #246 live |
| Later | `training_2_length_plans_drafts.sql` | When those Programs are released |
| Later | `training_2_home_both_sides_plans.sql`, `p6_1`, then `p6_3` | Home/Gym activation only. The home plans before publishing the home workouts |

#246 can go before #243. It is safe on today's database, but two limits stay until step 2: two phones starting in the same
moment can create two workouts, and changing the length after a cut-off Start opens the first one.

## Combining #243 and #246 (whichever merges second)

1. Page startup: keep both blocks.
2. Opening an unfinished workout: today's equipment, then #243's clock, then `finishInterruptedStart`. If that returns `'finished'`, read
   `workout_session` again, because finishing moved the revision.
3. State variables: keep both.
4. Quick Session: keep both early exits.
5. Unknown answer to "is a workout open?": always stop (#243), and say it with `startProblem` so the sheet shows it (#246).
6. Another workout is open: ask `offerBeforeStart` first, with the workout's own link, then #246's messages.
7. `rep-range-flow.test.js`: keep both test sets. #243's emulated discard also calls `cascade()`.
8. `nutrition-boundary-inventory.test.js`: list all three reviewed calls. `supabase/README.md`: keep both entries.

9. `phase_439h_p6_3_atomic_workout_start.sql` conflicts only in its two fingerprints: both changes to the function merge cleanly. Use
   `c_guard_md5` `085e0cf5ac4b2f01ce2d69f6a0e87d07` and `c_start_md5` `3a3dd297bd965042b1205c25ff44c8cc`.

**Tested 2026-12-30** on a throwaway merge of #243 at `5971572` with this branch: every unit test, the database tests for
`workout_session` (106), `p6_3` (137), the length plans (31) and Routine access (94), and 26 Chromium flows. The older copy on
`test/integration-243-246` does not have the changes in point 9.

No existing test is removed or loosened by this. #243's own tests pass unchanged on the combined version.

## Rollback

| Undo | How |
|---|---|
| #246 | Revert its merge. Started workouts stay as they are. If step 5 was applied, also run `training_2_length_plans_live_recovery.sql`, because the older app would underestimate those lengths |
| Step 5 | `training_2_length_plans_live_recovery.sql`. The four Programs go back to one length |
| Step 3 | `training_2_gym_length_versions_recovery.sql`. Only needed to change the workouts; the older app ignores them |
| Step 2 | `workout_session_inactivity_recovery.sql`. It refuses while a workout is parked or `p6_3` is present |

Undo database steps in reverse order. Every recovery stops without changes if the data is not as expected.

## After release

1. Start one workout from Home and a Program page (sheet first) and one from Train (straight to the workout).
2. Check the workout matches the list shown, and its time is within the length.
3. In the database, look for people with more than one open workout, and for open Program workouts with no exercises. Expect none new.
4. Watch the error log for a day for failed workout saves.
5. After step 5, check that Home Strength shows four lengths.

## iPhone checklist

Needs a real iPhone, installed from the Home Screen. About 10 minutes.

| # | Do this | Expect |
|---|---|---|
| 0 | On Train, tap 30, 45, 60 and 90, then Start | The text under the buttons changes at once. Start goes straight to that workout |
| 1 | Tap Start Workout on Home | The sheet slides up. Nothing is hidden by the notch or home bar |
| 2 | Scroll the exercise list, then drag the sheet down | The list scrolls, the page behind does not. The sheet closes and nothing started |
| 3 | Start, then swipe the app away within a second. Reopen it | One workout, with every exercise |
| 4 | Turn on Airplane Mode and tap Start | A message in the sheet. Turn it off, tap Start again: one workout |
| 5 | Start, lock the phone for 5 minutes, unlock | Same workout. The timer includes the 5 minutes |
| 6 | Set text size to the largest | Buttons and numbers stay readable |
| 7 | Turn on VoiceOver and choose a length | Each length is read with "selected" or "not available" |
| 8 | Start on the iPhone, then open Train on another device | The same workout opens |

**Already covered automatically, no device needed:** double taps, refresh, being cut off at any save, late and lost replies, two tabs,
two phones, sign-in expiring, another workout open, saved incomplete workouts, all Programs and lengths, screens from 320 px, and
reduced motion. These ran in Chromium or on an emulated database. Safari's own engine was not available.
