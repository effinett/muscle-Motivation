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

## Results on `1d1e0c60413b2c24276b7cf9af27c9b05ecc6c1d`, 2026-12-30

| Check | Result |
|---|---|
| `npm run verify` | 4,506 pass, 0 fail, 14 skipped (they call the live USDA search) |
| Database, PostgreSQL 16 | 474 pass, 0 fail: `workout_session` 106, `p6_3` 137, length plans 31, Routine access 94, `p6_1` 61, `p6_2` 45 |
| Page navigation, Chromium | 66 of 66. The same 66 pass on merge 2, without #251 |
| Browsing, Chromium | 29 of 29 |
| Start flows, Chromium | 26 of 26, including offline, two tabs and an interrupted Start |
| Tests kept | Every test in `main`, #243, #246 and #251 is here, except 13 that #246 replaced with its own and 12 that `main` had already replaced (#241) |
| Not run on this commit | WebKit, PostgreSQL 17, a real iPhone |

## Isolation

- Only `musclemotivation.fit` and `www.musclemotivation.fit` can reach the live database. `QA_HOSTS` is empty and no page loads a QA setting. Checked in a browser on
  16 pages under live, preview, local and look-alike addresses: everywhere else, nothing connects.
- Same as `main`: `app-config.js`, `supabase.js`, `analytics-core.js`, `vercel.json`, `api/`, CI, dependencies and `calculator.html`.
- Home/Gym is off. Every database file is still in `supabase/pending/` and none was applied.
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

### #243 lines

| # | Do this | Pass | Needs |
|---|---|---|---|
| C1 | Airplane Mode on, change a set, turn it off | It saves by itself. Reopen the app: the set is there | |
| C2 | Airplane Mode on, change a set, tap Finish | It does not finish, and lists the set. Back online, Try Again: saved, then Finish works | |
| C3 | Open a workout idle for more than 3 hours | Resume, Save or Discard. Resume keeps the sets and does not count the idle time | Migration |
| C4 | The same, choose Save | Kept as incomplete in Workout History, no record or streak. It can be resumed | Migration |
| C5 | Open the app with a workout idle for more than 12 hours | Saved as incomplete by itself, with a message. A new workout can start | Migration |

"Migration" means `workout_session_inactivity.sql` in the **QA** database, plus workouts made to look old there. Both need Effi's approval. The live database is not involved.
R1 to R14: `docs/pre-workout-sheet/iphone-qa.md`. B1 to B10: `docs/active-workout-browsing.md`.
