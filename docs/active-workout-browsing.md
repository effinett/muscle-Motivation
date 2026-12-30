# Looking around during a workout

**Draft, on its own branch. Not part of #246.** From the iPhone round of 2026-12-30: with a workout open, Train only ever showed that workout, so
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

Leaving Train while browsing no longer asks "Leave site?", because nothing would be lost. With #243, a set that has not reached the server
still holds the page.

## With #243 (automatic closure)

#243 owns closing, saving as incomplete and recovery. This branch changes none of it. When both are in:

1. `keepOpenWorkout()` should offer #243's choice (`offerBeforeStart`) with the workout the person tapped, instead of the message.
2. Load `workout-session.js` before `workout-bar.js` on the Program pages and Workout History, so an incomplete workout shows no bar. The bar
   already uses `WorkoutSession.findOpen` when it is there.
3. The dirty check already reads #243's `unsentSets`.

**Recommended order:** #243, then #246, then this.

## Not included

Copying a past workout into a new one. It needs its own evaluation.

## Checking it

`node --test workout-bar.test.js mm-dirty.test.js`. In a browser: 25 checks each in Chromium and Playwright WebKit. **Not tested on an iPhone.**
