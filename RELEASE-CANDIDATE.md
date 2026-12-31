# test/release-candidate: testing only, never merge

This branch combines three open PRs so they can be tested together. **Never merge it into `main`, never open a PR from it, never deploy it.** Each PR stays
with its owner and is merged on its own, in the order below. Approved by Effi for isolated testing, 2026-12-30.

## What is in it

| Order | Part | Commit used | Merge commit here |
|---|---|---|---|
| | `main` | `a42172da3ac9559fdd8f7b909442d1100734ffc9` | |
| 1 | #243 automatic closure | `5971572bd9088dcb394cc8f200e66647381b24b2` | `4df39c203e4c0a18894a0ce26566b8e7a5510182` |
| 2 | #246 pre-workout sheet | `210234dc02afa94a5cdc662e675a4e183b7435e0` | `41cd6d39f2bcde9f8bd6484a651217ad363aea09` |
| 3 | #251 browsing during a workout | `4d7b07c7e87247f3deb1d4046af8b10d404946fc` | `0ba99cf91474667b9698066666621410acf80952` |
| 4 | Loads `workout-session.js` where the open workout is looked up (six pages) | | `1d1e0c60413b2c24276b7cf9af27c9b05ecc6c1d` |

`git show --remerge-diff <merge commit>` shows exactly what was resolved by hand. If any PR moves, this branch is out of date and must be rebuilt.
Code fixes go to the PR that owns them, never here.

## Results on `1d1e0c60413b2c24276b7cf9af27c9b05ecc6c1d`, 2026-12-30 and 31

| Check | Result |
|---|---|
| `npm run verify` | 4,506 pass, 0 fail, 14 skipped (they call the live USDA search) |
| Database, PostgreSQL 16 | 474 pass, 0 fail: `workout_session` 106, `p6_3` 137, length plans 31, Routine access 94, `p6_1` 61, `p6_2` 45 |
| Page navigation, Chromium | 66 of 66. The same 66 pass on merge 2, without #251 |
| Browsing, Chromium | 29 of 29 |
| Start flows, Chromium | 26 of 26, including offline and an interrupted Start |
| Tests kept | Every test in `main`, #243, #246 and #251 is here, except 13 that #246 replaced with its own and 12 that `main` had already replaced (#241) |
| The same browser checks, WebKit | 121 of 121. One tap timed out once while the sheet was still sliding in, and passed on three repeats |
| The same database checks, PostgreSQL 17.12 | 474 pass, 0 fail, plus 178 for the Progress migration |
| Exact limits, PostgreSQL 16 and 17 | A microsecond under 3 h: not asked. Exactly 3 h: asked. A microsecond under 12 h: open. A microsecond over: saved as incomplete |
| Not run | A real iPhone |

### Unfinished workouts, on the QA database

`workout_session_inactivity.sql` was applied to the QA database only (MM-QA, `ixfnslclhqbrkeeyguze`), 2026-12-31, approved by Effi. The migration first checked
that every account there is synthetic, and afterwards that all four functions match the file here. The live database was not touched.

The QA site's own files, a synthetic account, two devices and up to four tabs, in Chromium and in WebKit: every check passes (47 in each).

| Area | Result |
|---|---|
| 45 s under 3 h, and at 3 h | Not asked, then asked. A page left open asks when it is looked at again |
| Resume, Save, Discard | Sets kept and no idle time added. Incomplete, listed once, resumable, finishes once. Only the chosen workout goes |
| 1 min under 12 h, and at 12 h | Asked and still open, then saved as incomplete by itself |
| Two tabs on each of two devices at 12 h | Saved once, no copy |
| Offline, two devices | Nothing is claimed that did not happen. A late set is kept. A choice made on old information is refused |
| **Known gap** | A change made offline is lost if the app is closed before it reconnects. Sets already saved are safe. Not new: roadmap §10.19, launch-blocking |

## Isolation

- Only `musclemotivation.fit` and `www.musclemotivation.fit` can reach the live database. `QA_HOSTS` is empty and no page loads a QA setting. Checked in a browser on
  16 pages under live, preview, local and look-alike addresses: everywhere else, nothing connects.
- Same as `main`: `app-config.js`, `supabase.js`, `analytics-core.js`, `vercel.json`, `api/`, CI, dependencies and `calculator.html`.
- Home/Gym is off. Every database file is still in `supabase/pending/` and none was applied to the live database.
- The `qa` branch is not in here.

## One iPhone session instead of several

**Yes, one combined QA build can replace separate rounds.** It is also stronger evidence for #246: QA build 3 has #246 without #243, which is not what
will be released, so its start and reopen lines (R7 to R10) would need repeating.

| Rule | Why |
|---|---|
| Every line belongs to one PR and is recorded for that PR | R = #246, B = #251, C = #243. A failure blocks only its own PR and those after it |
| No line is dropped because another looks similar | The time is saved by not repeating rounds |
| **R8 is run once more without #251**, unless #251 ships in the same release | It is the only R line where #251 changes what is on screen (the workout bar) |
| A failed line is repeated on QA build 3 | Fails there too: #246. Passes there: #243 or #251 |
| If #243 changes in review | Repeat R7 to R10, B8 and C |
| If #246 changes | Repeat the R lines it touches |

With no workout open, #251 shows nothing and its checks do nothing, so R1 to R7 and R10 to R14 count for #246 with or without it.

### The build to use

**QA build 5**, branch `qa` at `5be6768313c41680280387f8f047f46f8c0be68f`. Build 4 is still correct, but it cannot show the 3 and 12 hour rules without really waiting.
Build 5 is build 4 with one more page, `qa-idle.html` (QA Clock), which makes the tester's own open workout look older. Every app file is identical.

### One checklist, in order

34 steps. Lines marked R are for #246, B for #251, C for #243. **Computer** means `/qa-idle.html` on the QA site, signed in with the same QA account.
"Reopen" means close the app fully, open it and tap Train.

**1. No workout open**

| Step | Line | Do this | Pass |
|---|---|---|---|
| 1 | R1 | Train, Programs, scroll down, open a Program, pick a different workout, tap Start Workout. Swipe the sheet down **slowly** | The Program page is behind it the whole way. Same workout picked, same place |
| 2 | R2 | Open it again, swipe half-way and let go. Close it with X. Open and close it five times quickly | Half-way: it settles back open. Every close shows the Program page |
| 3 | R5 | Open the sheet, swipe from the left edge | The sheet goes, the Program page stays |
| 4 | R3 | Swipe from the left edge again. Open a Program and do it once more, but cancel half-way | Programs, where you had scrolled to. Never Today. Cancelled: you stay |
| 5 | R4 | Tap **← Programs** | Programs, same place |
| 6 | R13 | Advanced Muscle, Upper A, 90 minutes | "You'll use" lists a bench and a pull-up bar. The walk has one name in both places |
| 7 | R12 | VoiceOver on: open and close that sheet. VoiceOver off | It reads the sheet only, then returns to Start Workout |
| 8 | R6 | Home: scroll a little, tap Start Workout, swipe the sheet down slowly | Home is behind it the whole way |
| 9 | R11 | Do step 1 once in Safari | Same as from the Home Screen icon |

**2. Starting**

| Step | Line | Do this | Pass |
|---|---|---|---|
| 10 | R10 | Open a sheet, Airplane Mode on, tap Start. Airplane Mode off, tap Start. Then discard it | A clear message, then one complete workout |
| 11 | R9 | Start from a Program and swipe the app away within a second. Reopen. Discard it if there is one | One complete workout, or none |
| 12 | R7 | On a Program, pick 45, tap Start twice quickly. **Keep this workout** | One workout, the one shown |

**3. Browsing with that workout open**

| Step | Line | Do this | Pass |
|---|---|---|---|
| 13 | R8 | Log a set, swipe back, then open Train | The Program page, no sheet, with the Resume bar. Train: same workout and set |
| 14 | B1 | Log a second set, type a weight in a third, start a rest, tap **Browse Train** | Train, with the bar. The rest timer still counts. Nothing covers anything |
| 15 | B2 | Tap Today, Workouts, Programs, then **Resume** | Same screen and place. Sets, typed weight and timers right |
| 16 | B3 | Browse, open a Program, scroll, swipe back twice | Program, then Programs where you were, with the bar. Never Today |
| 17 | B4 | Browse, then tap Start in Quick Session, on a saved workout, on the next-up card and on a Program | Always the workout in progress |
| 18 | B10 | VoiceOver on: browse and find the bar. VoiceOver off | "Resume workout in progress" and the workout's name |
| 19 | B5 | Progress, Workout History, tap the bar | The workout, with every set |
| 20 | B6 | Browse, lock the phone for 3 minutes, unlock, Resume | Time moved on by 3 minutes. No set missing |
| 21 | B7 | Browse to a Program, then reopen | Same workout, sets and time |

**4. No connection**

| Step | Line | Do this | Pass |
|---|---|---|---|
| 22 | C1 | Airplane Mode on, change a set, Airplane Mode off. Reopen | The change is there |
| 23 | B8 | Airplane Mode on, log a set, tap **Browse Train**. Then Airplane Mode off, Try Again | It stays and lists that set. Then it saves, and browsing works |
| 24 | C9 | Airplane Mode on, change a set, close the app fully, Airplane Mode off, open it | Every set saved before is there. **The last change is missing: the known gap** |

**5. 3 hours**

| Step | Line | Do this | Pass |
|---|---|---|---|
| 25 | C6 | Computer: **Just under 3 hours**. Reopen within 4 minutes | No question. The timer reads nearly 3 hours: shorter gaps count as training |
| 26 | C3 | Computer: **Past 3 hours**. Reopen, tap **Resume** | Unfinished Workout asks, with the right number of sets. All sets kept, idle time not counted |
| 27 | C8 | Computer: **Past 3 hours**. Reopen and leave the question open. On the computer open Train on the QA site, Resume, log a set. On the phone tap **Save** | "This workout just changed". Nothing lost, and the new set appears on the phone |
| 28 | C4 | Computer: **Past 3 hours**. Reopen, tap **Save**. Open Workout History, then Resume it from Incomplete Workouts | Listed once, with its sets, not as finished. It opens with every set |

**6. 12 hours**

| Step | Line | Do this | Pass |
|---|---|---|---|
| 29 | C6 | Computer: **Just under 12 hours**. Reopen within 4 minutes, tap **Resume** | The question, not closed |
| 30 | C5 | Computer: **Past 12 hours**. Close the app fully and open it. Do it again | "Saved as incomplete". In Workout History once, with its sets, also after the second time |
| 31 | C7 | Start another workout and log a set. In Workout History tap **Resume** on the incomplete one. Tap **Discard this workout**, **Cancel**, then discard it | It asks about the open one first. Cancel changes nothing. After Discard, only the newer one is gone and the first opens with its sets |

**7. Finish**

| Step | Line | Do this | Pass |
|---|---|---|---|
| 32 | C2 | Airplane Mode on, change a set, tap Finish. Airplane Mode off, Try Again, Finish | It does not finish, and lists the set. Then it saves and finishes |
| 33 | B9 | Open Programs, a Program, then Workout History | No bar. One finished workout, with every set |
| 34 | R14 | Think back over every page | The red strip never covered a button, a title or the sheet |

**Record:** date, iPhone model, iOS version, build on the strip, Safari or icon, and the step numbers that failed.
