# iPhone QA record

Three kinds of evidence, kept apart: what was **seen on a real iPhone**, what **automated tests** cover, and what is **still to certify by
hand**. A desktop browser, WebKit included, never proves how a swipe feels on an iPhone.

## Round 1, 2026-12-30

Physical iPhone, QA site built from `qa` at `98125bf`. Reported by Effi. The iPhone model and iOS version were not recorded.

### Problems found

| # | Seen on the iPhone | Cause | Status |
|---|---|---|---|
| 1 | Program page, Start Workout, swipe down slowly: Train Today shows behind the sheet | Start loaded Train as a new page and opened the sheet there | Fixed. **Retest** |
| 2 | Swipe back from a Program: Programs appears, then jumps to Today, sometimes part-way down | Train did not record its tab, so the rebuilt page opened Today with the Programs scroll position | Fixed. **Retest** |
| 3 | With a workout open, Train always shows that workout. No way to browse, so the second-workout test could not be done | By design until now | Separate draft, see below |
| 4 | Equipment line leaves out the bench and pull-up bar | It read only the catalog's one equipment tag | Fixed for every Program |
| 5 | "Easy walk" in the summary, "Brisk Walk" or "Incline Treadmill Walk" in the list | Fixed wording in the summary | Fixed. The summary uses the workout's own name |
| 6 | Bodyweight Foundations Full Body A has no upper-back work at 30 to 60 minutes | True, all week. See [bodyweight-balance.md](bodyweight-balance.md) | Reported. No workout changed |
| 7 | No Home/Gym choice | Expected: the switch is off and no published workout has two versions | No change |
| 8 | The red QA strip covers some headers | QA site only | Fixed on branch `qa` only |

**Also found while testing the fix, not on the phone:** tapping Start on Home could crash the page in WebKit, the engine Safari is built on
(about 1 run in 5). It is in the live app too, but there the tap leaves the page at once. A brightness fade on that button clashed with the
press animation. The fade is removed: 0 crashes in 110 runs. R6 covers it.

### Length estimates: 28 of 28 match

Estimates shown on the phone at 30 / 45 / 60 / 90. **They are displayed estimates, not timed workouts.** None is over its length. Rebuilt
independently from the Program data, every one is identical, including the sets, exercises and walks that were written down
(`iphone-duration-evidence.test.js`). Nothing in this round changes a workout or its timing, so they do not need repeating.

| Workout | Minutes | Also recorded |
|---|---|---|
| Muscle Gain, Full A | 29 / 44 / 59 / 88 | |
| 90-Day Fat Loss Blueprint, Full A | 26 / 44 / 60 / 90 | No walk at 30 and 45, optional incline walk at 60 and 90 |
| Glute Builder, Glute A | 28 / 45 / 59 / 87 | 3 / 5 / 7 / 10 exercises, 9 / 15 / 20 / 33 sets. Hip Thrust goes from 4 to 5 sets at 90 |
| Home Strength, Full Body A | 29 / 42 / 57 / 90 | 5 / 6 / 8 / 8 exercises, 11 / 17 / 24 / 26 sets. Optional 25 min walk at 90 |
| Bodyweight Foundations, Full Body A | 29 / 42 / 59 / 86 | 5 / 5 / 5 / 7 exercises, 10 / 15 / 16 / 22 sets. Optional walk 0 / 0 / 13 / 25 min |
| Advanced Muscle, Upper A | 29 / 44 / 59 / 90 | 4 / 6 / 6 / 9 exercises, 10 / 16 / 22 / 31 sets. Optional 11 min incline walk at 90 |
| Advanced Fat Loss, Lower | 26 / 44 / 60 / 87 | 3 / 5 / 5 / 7 exercises, 8 / 16 / 16 / 23 sets. Optional walk 0 / 0 / 13 / 25 min |

### Everything else that was tried

Effi reported that these were included in the round. A pass or fail for each line, the phone model and the iOS version are not written down
anywhere in the repository or its pull requests, so none is marked as a final pass here. The numbers are lines of the
[iPhone checklist](release.md#iphone-checklist).

| Line | Area | On the iPhone | Automated |
|---|---|---|---|
| 1 | Switching length | Tried; the 28 readings above | Yes |
| 2 | Start from Train | Tried, result not recorded | Yes |
| 3, 5 | Home preview, closing the sheet | Tried. **Changed since: retest** | Yes |
| 4 | Expanding and scrolling the list | Tried, result not recorded | Yes |
| 6 | Rapid and repeated Start | Tried. **Changed since: retest** | Yes |
| 7 | Interrupted Start | Tried: a workout with 14 sets came back | Yes |
| 8, 9 | Offline and reconnecting | Tried, result not recorded | Yes |
| 10 | Timer | Tried, result not recorded | Yes |
| 11 | A logged set survives closing the app | **Seen:** squat 135 lb × 8 was still there | Yes |
| 12 | Second workout | **Not done.** Blocked by finding 3 | Yes |
| 13 | Bold Text and Reduce Motion | Tried, result not recorded | Reduced motion only |
| 14 | Safari at 150% | Tried, result not recorded | Layout only |
| 15 | VoiceOver | Tried, result not recorded | Focus order and labels only |
| 16 | Landscape | Tried, result not recorded | Layout only |
| 17 | No Home/Gym choice | **Seen:** none | Yes |
| 18 | Seven Programs at four lengths | **Seen:** seven workouts, 28 readings | Yes, all workouts |

## Round 2: short retest

About 8 minutes, on the new QA site. The red strip must say **build 3 · cd32e3e**. Only what changed. **Do not repeat the 28 lengths.** Update the Home Screen app first: close it fully and open it
again. Discard after each start: **Finish**, **Discard this workout**, **Discard**.

| # | Do this | Pass |
|---|---|---|
| R1 | Train, Programs, scroll down, open a Program, pick a different workout, tap Start Workout. Swipe the sheet down **slowly** | The Program page is behind it the whole way. Same workout still picked, same place on the page |
| R2 | Open it again, swipe half-way and let go. Then close it with X. Open and close it five times quickly | Half-way: it settles back open. Every close shows the Program page |
| R3 | Swipe from the left edge to go back. Do it once more, but cancel the swipe half-way | Programs, where you had scrolled to. It never jumps to Today. Cancelled: you stay on the Program |
| R4 | Open a Program again and tap **← Programs** | Same: Programs, same place |
| R5 | Open the sheet, then swipe from the left edge | The sheet goes, the Program page stays |
| R6 | Home: scroll a little, tap Start Workout, swipe the sheet down slowly | Home is behind it the whole way |
| R7 | On a Program, pick 45, tap Start twice quickly | One workout, the one shown. It opens once |
| R8 | With a set logged, swipe back from the workout, then open Train | The Program page, no sheet. Train shows the same workout and set |
| R9 | Discard. Start from a Program and swipe the app away within a second. Reopen it | One complete workout, or none. Never two, never a partial one |
| R10 | Discard. Open a sheet, turn on Airplane Mode, tap Start. Then turn it off and tap Start | A clear message, then one complete workout |
| R11 | Do R1 once in Safari and once from the Home Screen icon | Same in both |
| R12 | VoiceOver on: open and close the sheet on a Program | It reads the sheet only, then returns to Start Workout |
| R13 | Open Advanced Muscle, Upper A at 90 | "You'll use" lists a bench and a pull-up bar. The walk has the same name in the summary and the list |
| R14 | On every page above, look at the red strip | It never covers a button, a title or the sheet |

**Record:** date · iPhone model · iOS version · build shown on the QA site · Safari or icon · lines failed.

To close round 1, also write pass or fail for lines 2, 4, 8 to 10, 13, 14 and 16. If you are sure of the results, no repeat is needed.
