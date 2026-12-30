# Independent verification of the combined release

For a reviewer who did not write this code. The release is **#243 + #246** on `main`. **#251** (browsing during a workout) is optional and comes last.
Review only: no merge, no deployment, no live database, no push to these branches.

## What to check out

| Part | Commit |
|---|---|
| `main` | `a42172d` |
| #243 | `5971572` |
| #246 | its current head. App code last changed in `2f41ecf`; later commits are documents |
| #251 | its current head. App code last changed in `2c6a715` |

Merge in that order. How to resolve the conflicts: [release.md](release.md#combining-243-and-246-whichever-merges-second). The author's own merge can be
supplied as a file. **Resolving it again yourself and comparing the two is the stronger check.**

## Run

1. `npm run verify` on Node 24. Every test passes except 14 skipped ones, which call the live USDA search.
2. Database tests on throwaway PostgreSQL 16 and 17, from `benchmarks/`:

| Script | Checks |
|---|---|
| `test-workout-session.sh` | 106 |
| `test-p6_3-start.sh` | 137 |
| `test-length-plans.sh` | 31 |
| `test-phase5-access.sh` | 94. Needs a local server on `/tmp:5433` with database `d8`, holding the exercise catalog without its ten newest rows. Without it, almost every line fails |
| `test-p6_1-prescription.sh`, `test-p6_2-abilities.sh` | 61, 45 |

## Try to break

Do not start from the author's test list. These would each stop the release:

| # | Claim | Ways to attack it |
|---|---|---|
| 1 | One open workout per person | Double tap, two tabs, two phones, Back then Start, Start on every page with one open. Before and after #243's migration |
| 2 | The workout started is the one previewed | Change the length or the Program between preview and Start. Reuse an old Start link. Reload in the middle |
| 3 | No logged set is lost | Fail a set save, then finish, leave, browse, discard, or sign out. Edit a set while it is being sent. Set removed on another device |
| 4 | An unfinished workout earns nothing | Save as incomplete with every set done, then look at records, streak, progression and Program position |
| 5 | Timers never go back, reset or below zero | Phone clock wrong, locked phone, reload, browse and Resume |
| 6 | A sheet never exceeds its length | All 68 published workouts at 30, 45, 60 and 90 |
| 7 | A paid Program needs access | Open its Start link without membership, on the page and straight against the database |
| 8 | Home/Gym stays off | `ADAPTIVE_EQUIPMENT_GATE = false` in `workout.html`, and no page shows a Home/Gym choice for a published Program |
| 9 | The database files are safe to repeat and undo | Run each twice, on changed data, and its recovery. Read the lock order in `workout_session` |
| 10 | QA cannot reach the live database, and no QA setting is in the release | `QA_HOSTS` is empty, and no page loads `app-config.qa.js` or `qa-banner.css` |

## Report

For each line: pass, fail or not tested, with the exact commit, the steps and what was seen. "Not tested" is a valid answer.

Automated checks cannot confirm iPhone swipe-back, timers after the phone locks, or VoiceOver. Those stay on the [iPhone retest](iphone-qa.md#round-2-short-retest).
