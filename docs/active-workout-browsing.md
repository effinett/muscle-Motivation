# Looking around during a workout

**Draft, in its own PR, stacked on #246. Not in #246 and not in QA build 3.** From the iPhone round of 2026-12-30: with a workout open, Train only ever showed that workout, so
Programs, past workouts and last week's numbers were out of reach.

## What it does

- An open workout has **Browse Train** at the top. It shows Train with a bar at the bottom: name, time so far and **Resume**.
- The bar is also on the Program pages and Workout History. Home already has its own Resume.
- Tapping **Train**, or opening the app, still goes straight to the workout.

## What stays true

| Rule | How |
|---|---|
| One workout | Quick Session, saved workouts and the next-up card all ask `keepOpenWorkout()` first: they show the open workout. From a Program page, Start opens the workout in progress, as before |
| Nothing lost or reset | On Train the workout stays in the same page, only hidden. Sets, half-typed values, scroll position and both timers carry on. Elsewhere, every confirmed set and both timer starts are already saved |
| Nothing written | The bar and browsing only read. No progression, enrolment or workout row changes |
| Never guesses | If it cannot be told whether a workout is open, no bar shows. Every Start still checks for itself |

**A set that has not reached the server lives only in the workout page.** With #243, **Browse Train** first sends every waiting set. If one cannot be
saved, for example offline, the workout stays on screen and the sets are listed. Sets cannot be edited while browsing, so none can be left behind.
Without #243 nothing knows whether a set was saved, so leaving Train still asks "Leave site?", as today. iPhones may skip that question. **That is
why #243 is required first, not only recommended.**

## Dependencies and merge order

| Order | What | Why |
|---|---|---|
| 1 | #243 and `workout_session_inactivity.sql` | Owns the queue of unsent sets, closing, saving as incomplete and recovery |
| 2 | #246 | This branch is built on its page state, Back handling and guarded Start |
| 3 | This | Its PR points at #246's branch, so it shows only its own changes. **Do not merge it there**: that would add it to #246. When #246 is in `main`, point it at `main`, take `main` in, and repeat the checks |

It has no database change of its own and can be released later than the other two, or not at all.

**When #243 and #246 are both in:** load `workout-session.js` on the five Program pages before `session-open.js`, and on Workout History before
`workout-bar.js`. Otherwise a workout saved as incomplete can show as "in progress". With it, looking for the open workout also lets #243 set aside one
that has been idle for 12 hours, as every other page does.

Optional later: `keepOpenWorkout()` could offer #243's Resume, Save or Discard for the workout the person tapped, instead of its message.

## Not included

Copying a past workout into a new one. It needs its own evaluation.

## Checking it

`node --test workout-bar.test.js mm-dirty.test.js`, then the browser checks. Desktop browsers do not prove iOS gestures, timers after the phone
locks, or what iOS does to a page in the background. **Not tested on an iPhone.**

### iPhone check, separate from #246's

Not possible on QA build 3. It needs its own QA build, after #246's retest passes. Use the Home Screen icon.

| # | Do this | Pass |
|---|---|---|
| B1 | Start a workout, log two sets, type a weight in a third, start a rest. Tap **Browse Train** | Train, with the bar showing the workout's name and time. The rest timer still counts. Nothing covers anything else |
| B2 | Tap Today, Workouts and Programs, then **Resume** | The same screen, scrolled where you were, with the sets, the typed weight and both timers right |
| B3 | Browse, open a Program, scroll, swipe back twice | Program, then Programs where you were, with the bar each time. Never Today |
| B4 | Browse, then tap Start in Quick Session, on a saved workout, on the next-up card and on a Program page | Always the workout in progress. Never a second one |
| B5 | Open Workout History from Progress, then tap the bar | The workout, with every set |
| B6 | Browse, lock the phone for 3 minutes, unlock, Resume | Time has moved on by 3 minutes. No set is missing |
| B7 | Browse to a Program, close the app fully, reopen it and open Train | The same workout, sets and time |
| B8 | Airplane Mode on, log a set, tap **Browse Train** | It stays on the workout and lists that set. Airplane Mode off, Try Again: saved, and browsing works |
| B9 | Finish the workout, then open Programs and a Program | No bar anywhere |
| B10 | VoiceOver on: browse and find the bar | It reads "Resume workout in progress" and the workout's name |

B8 needs #243 in the same build.
