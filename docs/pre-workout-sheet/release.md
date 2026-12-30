# Pre-workout sheet: release plan

Nothing here has been merged or applied. The workouts and lengths in steps 3 and 5 were approved on 2026-12-30. Each merge, database
change and rollback still needs Effi's go-ahead when it happens. Merging to `main` deploys.

Checked 2026-12-30: `main` is `a42172d`, already in this branch. Production's migration list has none of the files below.

## Recommended order

| Step | What | Before it |
|---|---|---|
| 1 | Merge **#243** (automatic closure) | Merge `main` into it (three small conflicts; a tested resolution is in a comment on #243), then its second review and a green `verify` |
| 2 | Apply `workout_session_inactivity.sql` | #243 live. Its test passes on PostgreSQL 17 |
| 3 | Apply `training_2_gym_length_versions.sql` | Nothing. The app live today ignores it |
| 4 | Merge **#246** | Merge `main` into it using the resolution below, a green `verify`, the [iPhone retest](iphone-qa.md#round-2-short-retest) and the [independent verification](independent-verification.md) |
| 5 | Apply `training_2_length_plans_live.sql` | #246 live, then part B of the iPhone checklist |
| 6 | Close **#181** | Steps 3 to 5 checked live. Until then it stays open |
| Later, optional | Merge **#251** (browsing during a workout) | #243 and #246 in `main`, its base changed to `main`, and its own iPhone check. No database change |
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

10. Startup now calls `openProgramLink` instead of `prepareSessionSetup`, and the sheet can hand over a confirmed Start. #243's checks inside
   `startProgramSession` and `prepareSessionSetup` still cover both. If `offerBeforeStart` puts a question on screen for a handed-over
   Start, `openProgramLink` returns null without opening the sheet, because #243 keeps `currentWorkout` set while it asks. Keep it that way.
11. Home and the Program pages need `workout-session.js` too, before `session-open.js`. Without it, a workout saved as incomplete counts as open there,
   and the tap goes to `workout.html`, which handles it: safe, only less smooth.

**Tested 2026-12-30** on throwaway merges with #243 at `5971572`, with the page navigation and crash fixes:

| Combination | Unit tests | Page checks |
|---|---|---|
| #243 + #246 | 4,499 pass, 0 fail, 14 skipped | 66 of 66 in Chromium and in WebKit |
| #243 + #246 + #251, with point 11 done | 4,506 pass, 0 fail, 14 skipped | 66 of 66 and 29 of 29 in Chromium. WebKit passed 66 and 25 before #251's last change and point 11, and was not rerun |

On all three together, PostgreSQL 16 passes `workout_session` (106), `p6_3` (137), the length plans (31), Routine access (94), `p6_1` (61) and `p6_2` (45).
The files have not changed since they also passed on PostgreSQL 17. The older copy on `test/integration-243-246` is out of date.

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

## What was tested, and what that proves

| Test | Proves | Does not prove |
|---|---|---|
| Playwright WebKit 26.6 on Linux, 2026-12-30: 92 checks | The pages work in the browser engine that Safari is built on, at iPhone sizes | Anything about Safari itself or a real iPhone |
| Safari | **Not tested.** Apple's Safari does not run on Linux | |
| The hosted QA site, 2026-12-30, WebKit 26.6 and Chromium | Real sign-in, saving, finishing and recovery against a real Supabase database; all 68 published workouts open and none is over its length; accounts cannot read each other or give themselves access; no page connects to the live database (measured at network level) | Safari, a real iPhone, or the live database |
| A real iPhone, 2026-12-30, QA site at `98125bf` | 28 length estimates match; a logged set and an interrupted Start came back. Two navigation faults found | The fixes for those faults. See [iphone-qa.md](iphone-qa.md) |

PostgreSQL 17.12 (production runs 17.6): every pending file for this release was applied, applied twice, applied to changed data (it
refuses), and rolled back. All passed.

**14 unit tests are skipped, by design.** All are in `usda-search.test.js`. They call the live USDA food search and run only with a key.
Offline food tests cover the same ranking rules. This release changes no food code, so they add no risk to it.

## iPhone checklist

**Round 1 is done. Next is the [short retest](iphone-qa.md#round-2-short-retest), not this full list.** Line by line status: [iphone-qa.md](iphone-qa.md).

About 20 minutes. Release only if every line passes. If one fails, note the number and take a screenshot.

**Before you start**

- An iPhone on its normal iOS version. Write down the model and version.
- **Part A runs on the QA site, not on this PR's preview.** Previews are deliberately cut off from every database ("NOT CONNECTED"). That is
  a safeguard (`docs/qa-environment-boundary.md`), not a fault. Never point a preview at the live database.
- The QA site has its own database with made-up accounts and every published Program. It must show the red strip "QA · SYNTHETIC DATA ·
  BUILD 3 · CD32E3E". If the strip is missing, shows another build, or says NOT CONNECTED, stop.
- **QA site: https://muscle-motivation-qa.pages.dev** (Cloudflare Pages, free plan), built from branch `qa`. Build 3 is `cd32e3e`, which holds this
  PR's app code at `2f41ecf`. It is live there only after its ZIP is uploaded. Branch `qa` is never merged. If app code changes here, rebuild and upload the QA site before testing.
- In Safari, open the QA site and sign in with the QA test account. Tap Share, then **Add to Home Screen**. Use the new icon from then on, and sign in again if it asks.
- Not available in QA: checkout, food search, AI, payments, Google sign-in, Program guide text, offline reopening. Part B covers the live app.
- After each step that starts a workout, discard it: **Finish**, **Discard this workout**, **Discard**.

### Part A. Before merging #246

| # | Do this | Pass |
|---|---|---|
| 1 | Train: tap 30, 45, 60, 90, then 30 again | Minutes, exercises and sets change at once. Minutes are never above the button |
| 2 | Tap Start on Train | The workout opens directly. Same exercises and sets as the preview. The timer starts near 0:00 and counts up |
| 3 | Discard it. On Home, tap Start Workout | The sheet slides up. Start is above the home bar and nothing is under the notch or Dynamic Island |
| 4 | Open **See exercises**, scroll to the end and keep pulling | Only the list moves. The page behind stays still |
| 5 | Drag the sheet down | It closes and you are back on Home. Train shows no open workout |
| 6 | Open the sheet, choose 45, tap Start twice quickly | One workout, the one shown. It opens once |
| 7 | Discard. Start again and swipe the app away within a second. Reopen it | One workout with every exercise and set, or none and you can start again. Never a partial one |
| 8 | Discard. Open the sheet, turn on Airplane Mode, tap Start | A message in the sheet, and it stays open |
| 9 | Turn Airplane Mode off and tap Start | One complete workout |
| 10 | Lock the phone for 5 minutes, then unlock | Same workout, same sets. The timer includes the 5 minutes |
| 11 | Log one set, close the app, reopen it | The set is still there |
| 12 | With that workout open, start a different one from the Program page | The open workout is shown. It is not replaced |
| 13 | Discard. Settings, Accessibility, Display & Text Size: turn on Bold Text and Reduce Motion. Open the sheet | Everything is readable, nothing cut off, no slide |
| 14 | In Safari (not the icon), open the QA site's Home, set the page zoom to 150% and open the sheet | You can scroll to everything and tap Start |
| 15 | Turn on VoiceOver. Open the sheet and swipe through it | It reads the title, each length, which one is selected, and Start. It never reads the page behind |
| 16 | Turn the phone sideways with the sheet open | You can scroll to everything, and Start is reachable |
| 17 | Look for Home or Gym choices | None, in any Program |
| 18 | Open one workout in each of the seven Programs, at 30, 45, 60 and 90. Do not start them | Minutes are never above the button. A length a workout does not have is greyed out with a reason |

### Part B. On the live app, after step 5

| # | Do this | Pass |
|---|---|---|
| 19 | Open the app from its usual icon, close it fully, reopen it | Train has the length buttons under Start |
| 20 | Repeat 2, 3, 6 and 7 | As above |
| 21 | Open Home Strength (or another Program from step 5) at all four lengths | All four are offered, each within its time |
| 22 | Start on the iPhone, then open Train on another device with the same account | The same workout opens |
| 23 | Do one full workout at 45 minutes, warm-up and rest included, and note the real time | Write it down. It shows how close the estimate is |

**Record:** date · iPhone model · iOS version · commit tested · lines failed · tested by.
