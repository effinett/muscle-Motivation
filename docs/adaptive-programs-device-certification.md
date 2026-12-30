# Adaptive Programs — Phase 6 device certification checklist

> **Not certified.** Adapted from #215 at 61f4e5f on 2026-12-30. Automated references
> describe earlier coverage. Rerun against the candidate and record device evidence separately.
> Use synthetic account labels and redact screenshots. Record OS, browser version, URL and time.

## 0. Preconditions (owner gates)

Follow [the QA boundary](qa-environment-boundary.md) and roadmap §2.5.1.
Verify each condition before testing. This checklist grants no approvals.

- **Fail-closed environment boundary (#218) merged.** Without it a preview cannot be told apart from
  production. With it, an unconfigured preview shows "not connected" and its API routes answer 503.
- **Vercel Preview scope remediation done** (`docs/security/vercel-preview-security-plan.md`, steps 1–2
  at least). Preview must hold no service role, no live Stripe and no paid AI before any device run.
- **QA project and fixture accounts approved.** Fixture accounts must be listed in
  `scripts/qa-fixture-accounts.json`, and `scripts/qa-preflight.js` must be green on the preview.
- **For §7: atomic Start applied to the QA project** (`supabase/pending/phase_439h_p6_3_atomic_workout_start.sql`,
  after p6_1 and, for the #243 version, workout_session_inactivity). Without it the flag-on prescribed Start **fails closed** (owner correction
  2026-12-17): nothing is written and the tester sees "We couldn’t start this workout safely". It
  never falls back to the old multi-request Start.

- **Build:** a preview build of the integrated branch (#203 with #213 and #214) with
  `ADAPTIVE_EQUIPMENT_GATE = true` **in that preview only**. Production keeps both switches off.
  Flipping them for a preview, or pointing a preview at non-production data, needs the owner's approval.
- **Data:** isolated QA project and approved synthetic accounts only. Stop on unknown routing.
- **Test profiles:**
  - **P1:** beginner, 3 days, dumbbells + adjustable bench + bands + door anchor, usual length 60.
  - **P2:** intermediate, 4 days, the same kit.
  - **P3:** beginner, 3 days, bands only (below the home minimum).
  - **P4:** a non-entitled account.
- **Devices:**
  - iPhone with Safari, and the same iPhone with the installed PWA (Add to Home Screen)
  - a second device (desktop browser or another phone)
  - an Android phone with Chrome and the installed PWA (VD-C)

For every step: **Pass** means every expected result holds. **Fail** means any one does not, or the
app shows an error, a blank screen, or a workout it should not have offered.

## 1. Preview-to-Start consistency at 30 / 45 / 60 / 90 minutes

**Steps (P1):**
1. Open Train. On the recommended card choose Home.
2. For each length 30, 45, 60 and 90:
   - Read the preview list: exercise names and set counts.
   - Tap Start, then compare with the workout that opens.
   - Discard it, and go back.

**Expected:**
- The workout has the same exercises, in the same order, with the same set counts as the preview.
- The name is the home Routine's name.
- The "About N min" line is at or below the chosen length.
- No exercise needs equipment P1 lacks.

**Automated:** `rep-range-flow.test.js`, "adaptive preview and Start agree" (one length);
`session-loader.test.js`. **Device-only:** the rendered preview at every length, tap targets and
layout at 320 / 390 / 430 px.

## 2. Standard (optional) session

**Steps (P2, 4 days):**
1. Open the Muscle Gain Program page.
2. Start Full Body A, which is not in a 4-day week.

**Expected:**
- A toast beginning "Standard session" appears.
- The workout respects P2's equipment.
- The workout is saved with mode optional, and the weekly schedule does not advance.

**Automated:** `rep-range-flow.test.js`, "an optional session outside the weekly plan…".

## 3. A length that cannot fit

**Steps:** use a profile and length the test data cannot build.

**Expected:**
- Start is blocked.
- The message names only lengths that do work, plus Gym.
- Nothing is saved.

**Automated:** "a home session that cannot fit…".

## 4. Reopen: browser and installed app

**Steps (P1, iPhone Safari, then the installed PWA):**
1. Start a home workout and log two sets.
2. Close the app fully: swipe it away.
3. Reopen it.

**Expected:**
- The unfinished workout resumes with both sets, the same exercises and targets, and the Home setup.
- Nothing is rebuilt.
- There is no second workout row.

**Device-only.** Automated coverage: the resume tests in `rep-range-flow.test.js` (harness, not a browser).

## 5. Cross-device resume

**Steps:**
1. Start on the iPhone and log a set.
2. Open Train on the second device.
3. Change the profile there: length, training days, experience and equipment.
4. Resume the workout on the second device.

**Expected:**
- The second device shows the saved workout with the original prescription, unchanged by the
  profile edits.
- Finishing on either device saves once.

**Automated:** "resume keeps the saved prescription after the length, schedule and experience
change", and "a second device and flag rollback keep saved targets".

## 6. Rest timer: backgrounded and locked screen

**Steps:**
1. Complete a set so the rest timer starts.
2. Lock the screen for longer than the rest period, then unlock.
3. Repeat, switching to another app instead of locking.

**Expected:**
- The remaining time reflects real elapsed time.
- At zero the timer shows done.
- The timer strip does not drift or jump on scroll (#211 fix).

**Automated:** `workout-rest-timer.test.js`. **Device-only:** real background and lock behaviour on
iOS Safari, the iOS PWA and the Android PWA.

## 7. Network interruption and duplicate prevention

**Steps:**
1. Turn on airplane mode, then tap Start.
2. Separately, start with a good connection and turn airplane mode on while the exercises are being saved.

**Expected:**
- With no connection: a clear message, and no workout row.
- Mid-save: "Workout only partly saved. Check your connection before continuing." and no
  duplicate exercises after reconnecting and reopening.
- Tapping Start twice quickly creates one workout.
- With site storage blocked (private browsing, full storage): Start shows "We couldn’t save this Start on
  your device, so nothing was sent." and no workout row exists.
- Start on phone A with the connection dropped after tapping, finish that workout on device B, then tap Start
  again on A: A asks "You already finished this session today. Start it again as a new workout?". Cancel →
  still one workout; OK → a second, new workout.

**Automated:**
- the blocked-launch tests and partial-save guards (harness);
- with p6_3, `benchmarks/test-p6_3-start.sh` (127 checks on disposable PostgreSQL 16):
  - one transaction for workout, exercises and sets;
  - a lost response retried with the same key and request returns the same workout;
  - the same key with a changed request is a `key_conflict` and writes nothing;
  - a concurrent two-device race creates one workout;
  - an old client's direct insert waits for the lock and is refused beside an atomic workout;
  - malformed, out-of-bounds or inconsistent payloads (snapshot ↔ exercise ↔ target) write nothing;
  - set rows that differ from the target (a recommendation) are accepted within 1–20; the target stays the snapshot's;
- `rep-range-flow.test.js` p6_3 cases (client retry and classification; storage disabled, full or dropped sends
  nothing; a finished key after a lost answer needs an explicit restart; a created Start that was never shown keeps
  its retry record until that same workout is on screen).

**Device-only:** real radio loss and double taps. With p6_3 applied, also check that after a
mid-Start loss and reconnect, reopening shows the one started workout (not "partly saved").

## 8. Offline logging and reconnect

**Steps:**
1. With a workout open, go offline.
2. Log sets, then reconnect.
3. Reopen the app.

**Expected:** each set is saved once and in order. If a set cannot be saved, the app says so and
never silently drops it.

**Device-only** (offline workout reliability is its own roadmap item; record the current behaviour
honestly). The synthetic outbox prototype (#219: atomic local commit, opId dedupe, fenced cross-tab
lease) is **not wired**. Its tests are evidence for the design only, never a pass for this step.

## 9. Equipment restrictions (Swap and picker)

**Steps (P1):**
1. In a home workout, open Swap on Dumbbell Press.
2. Open the picker; apply Bodyweight, then No equipment.

**Expected:**
- Swap offers nothing P1 lacks equipment for.
- Bodyweight lists Pull-Up with "Needs a pull-up bar."
- No equipment does not list Pull-Up, Dips or Bench Dip.
- A Bodyweight Foundations session offers only no-equipment exercises.

**Automated:** `exercise-requirements.test.js` (all 187 exercises, 374 Swap lists),
`exercise-filters.test.js`.

## 10. Entitlement

**Steps:** P4 opens the Muscle Gain session link directly. Then an entitled account whose access is
revoked during the test resumes an existing home workout.

**Expected:**
- P4 is denied, nothing is saved, and no home Routine is readable.
- The revoked account can still finish and see its log, but cannot add or swap from the home Routine.

**Automated:** "adaptive Start rejects inaccessible… sessions"; the resume rollback case. **QA
environment:** row-level security for a non-author account on approved test data (an owner gate).

## 11. Beginner ramp

**Steps (P1, fresh account):**
1. Complete sessions in this order:
   - a genuine session
   - a second session the same day
   - a session that skips the squat
   - a session with under ⅔ of its sets done
   - a genuine session the next week
2. Check the ramp (reduced sets) after each.

**Expected:** only the first and the last sessions count. The ramp ends after 2 × 3 = 6
qualifying days.

**Automated:** `ramp-exposure.test.js`, and "beginner ramp reads qualifying sessions".

## 12. Progression after a length change (#213)

**Steps:**
1. Complete a 30-minute day (2 sets at the top of the range).
2. Start a 60-minute day.

**Expected:** the exercise suggests the increase ("increase"), with today's set count. It does not
say "Complete all target sets".

**Automated:** `progression-historical-prescription.test.js`.

## 13. Flags off and rollback

**Steps:**
1. With an adaptive workout in progress, deploy the preview with the switches off.
2. Reopen the app.

**Expected:**
- The in-progress workout resumes with its saved targets.
- New workouts are the gym baseline, as recorded on the flag-off control build.
- No home Routine is read.

**Automated:** the flag-off and rollback cases in `rep-range-flow.test.js`.

## 14. Android (VD-C)

Repeat sections 1, 4, 6, 7 and 9 on Android Chrome and the installed Android PWA. Record install,
launch and reopen behaviour.

## Combined recovery checks for #243 and #246

On a candidate containing both changes, repeat §7 at each supported length. Interrupt Start
after the server commits but before the response arrives. Retry and verify one workout ID,
one prescription and the original duration choice. Repeat with storage denied.

At three idle hours verify Resume, Save and Discard. At twelve hours reopen and verify
the session is incomplete, resumable and earns no training credit. Confirm a second device’s
new set prevents a stale discard. Check that resumed duration excludes the long gap.
Record §8 separately. An in-memory retry cannot demonstrate recovery after closing the app.

## Record

Use one row per scenario and device. Mark unavailable prerequisites as blocked.


| # | Device / mode | Build + commit | Result | Evidence | Tester, date |
|---|---|---|---|---|---|
| 1–14 | | | not run | | |
