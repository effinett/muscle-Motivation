# Dedicated test account — mobile workout and Swap test

> **Status (2026-12-05): membership row INSERTED with the owner's explicit approval.** Re-verified
> first (same user id, the only account with that email, "MM Test", no purchases, no Stripe customer,
> marker unused); then the duplicate-safe insert in §2 ran once: purchases row
> `16da4364-39f4-4586-bd66-3cf27d20d0c1` (`ai_membership`, active, marker
> `qa-comp-membership-fa869cae`, 2026-12-05 22:40 UTC). Verified: under the account's own token it
> sees only that row, and `resolveProgramAccess` grants all seven membership Programs. No Stripe
> transaction. Purpose: end-to-end testing now and in future — first,
> the mobile workout and Swap test outstanding from the Phase 3 catalog release (roadmap 4.3.9H) — on
> an account that is not a real customer's, with no payment.

**The QA account** (read-only checks, 2026-12-04): user id `fa869cae-0f9b-4328-acbf-b562f08843fa`
(the email is held by the owner, not in the repository), created 2026-12-04 16:53 UTC with email and
password, email confirmed, the only account with that address; profile "MM Test", onboarding complete
(muscle gain, full gym, 4 days, intermediate); **no purchases, no Stripe customer id, no Programs, no
workouts**; profile tier `free`.

## 1. Create the account (done 2026-12-04; kept for reference)

1. Use an email address only for testing, that you control and is not your real member login, for
   example a plus-address of your own inbox (`yourname+mmtest@gmail.com`). Use **email and
   password**, not Google sign-in, so it stays separate from your Google account.
2. Open musclemotivation.fit in the phone's browser, sign up with that address and a password from
   your password manager, and confirm the email.
3. Onboarding: name **"MM Test"** (so it's obvious in any admin view). Goal *Build muscle*, gym access
   *Full gym*, 4 days a week, intermediate. Other answers don't matter.
4. Install the app to the home screen (Share → Add to Home Screen on iPhone; the install prompt on
   Android) and do the test from the installed app, as members do.
5. Send the test address to Claude in chat. Nothing else (no password).

## 2. Give it membership without a payment (needs your approval)

Membership is a `purchases` row with `product = 'ai_membership'` and `status = 'active'`
(`entitlement-core.js`); normally only the Stripe webhook writes it. Checkout has no promotion-code or
trial path today, so a $0 Stripe route would need a code and Stripe change. The smallest honest route
is **one manually inserted row**, clearly labelled:

```sql
-- Complimentary membership for the permanent QA account. Owner-approved <date>. No Stripe.
insert into public.purchases (user_id, product, status, stripe_session_id)
select u.id, 'ai_membership', 'active', 'qa-comp-membership-fa869cae'
from auth.users u
where u.id = 'fa869cae-0f9b-4328-acbf-b562f08843fa'
  and lower(u.email) = '<the QA address>'
  and not exists (select 1 from public.purchases p
                  where p.user_id = u.id and p.product = 'ai_membership')
on conflict (stripe_session_id) do nothing
returning id, user_id, product, status, stripe_session_id, created_at;
```

- **Duplicate-safe:** it inserts nothing if the account already has any membership row; the
  `qa-comp-…` marker in `stripe_session_id` (a plain unique index) can never match a real Stripe
  session (`cs_…`), and `on conflict … do nothing` makes a second run a no-op.
- **Only this account:** both the user id and the email must match.
- **No Stripe:** no customer, invoice, subscription or webhook event; `current_period_end` is empty, so
  the membership does not expire. Profile shows "Active" with no renewal date; "Manage billing" says
  "No billing account found" (the portal checks for a Stripe customer before calling Stripe); checkout
  refuses to sell this account a membership (`alreadyOwns`), so it can't be charged by accident.
- It goes through the same entitlement rule as every member (product + status), so the test sees
  exactly what a paying member sees.
- **Before inserting** (re-checked at the time): the exact user id, no existing active membership or
  real purchase for it.
- **After inserting:** read the row back and confirm the account gets member access.
- **Reversible:** `delete from public.purchases where user_id = 'fa869cae-0f9b-4328-acbf-b562f08843fa'
  and stripe_session_id = 'qa-comp-membership-fa869cae' returning id;` (also a write, on approval).

## 3. The test (from the installed app)

Tick each item; note anything odd with a screenshot.

> **Round 1 (owner, 2026-12-05): COMPLETE WITH DOCUMENTED EXCEPTIONS.** This closes the round, not the
> question of whether the release is bug-free. Defects found: QA-02 (Swap ranking and wording), QA-11
> (rest timer after leaving and returning), QA-12 (offline reopen). Full record and findings QA-01–QA-12:
> roadmap §10.16c and §10.17–§10.19.
>
> **Manual vs automated.** A ticked item below was performed by hand on the device in round 1. Where a
> Swap scenario's exact list contents are written out, the scenario was tested by hand and the exact
> contents are pinned by the automated Swap tests. Items verified **only** by automated checks (tests or
> the release gates) stay unticked and are carried to round 2.
>
> **Carried to round 2 (manual):** the ten Phase 3 additions found by search; "bent over dumbbell row"
> picks Dumbbell Bent-Over Row; Close-Grip Bench Press → Close-Grip Push-Up in Swap; completing a workout
> offline and its synchronization; progression after a completed workout is deleted; the deployed pages'
> cache headers (Claude, read-only, alongside the device test). Plus, once merged: the QA-11 rest-timer
> and QA-02 wording fixes.

**Workout**
- [x] Train → Muscle Gain → start the Program; today's session loads with exercises, sets and reps.
- [x] Change today's length (30 / 45 / 60 / 90): the session changes, and a different length
      applies to today only.
- [x] Log at least three exercises: weight, reps, a set marked done; rest timer runs.
- [x] Finish the workout: the completion screen, then History shows it with the right exercises.
- [x] Home's weekly workout counter updates, and the Program moves to the next session (Upper A → Lower A);
      personal records saved; an optional workout does not advance the schedule.
- [x] Rest timer stays visible while scrolling. **Leaving the workout and returning loses an active rest
      period** (QA-11, roadmap §10.18).
- [x] Delete a completed workout. *Progression recalculation afterwards: not yet verified.*
- [x] Quick Session: create, log, discard; discarding leaves no history entry or workout to resume.
- [x] Next session of the same exercise: the progression suggestion appears and makes sense.

**Swap** (open an exercise → Swap exercise)
- [x] Bench Press: "Best matches" lists close pressing alternatives, including Dumbbell Press and
      the new Dumbbell Floor Press. *Swap to Dumbbell Press worked; flat Dumbbell Press ranks below the
      barbell incline and decline presses (QA-02, roadmap §10.16c).*
- [x] Lat Pulldown: Band Lat Pulldown is a best match; rows are listed apart under "Related
      exercises" with the "different movement" hint.
- [x] Standing Calf Raise: Standing Dumbbell Calf Raise and Standing Bodyweight Calf Raise appear
      (the list shows the top five).
- [x] Leg Curl: Slider Leg Curl appears beside the machine curls.
- [x] Face Pull: no "Best matches"; Band Pull-Apart, Reverse Pec Deck and Rear Delt Fly under
      "Related exercises".
- [x] Add Front Raise with the exercise picker, then Swap it: the "nothing in the library is a genuine
      replacement" note and no list.
- [x] After a swap, the replacement starts without the old exercise's weight (no weight carried over);
      sets and rep range are kept, and the two exercises' histories stay separate.
- [ ] *(Round 2, manual.)* Exercise picker search finds each of the 10 Phase 3 additions by name: Band Lat Pulldown, Band
      Leg Extension, Brisk Walk, Dumbbell Floor Press, Dumbbell Pullover, Single-Leg Bodyweight Calf
      Raise, Single-Leg Dumbbell Calf Raise, Slider Leg Curl, Standing Bodyweight Calf Raise, Standing
      Dumbbell Calf Raise.
- [x] Catalog release 2 (live 2026-12-05): picker search finds Dumbbell Bent-Over Row, Floor Dumbbell
      Pullover, Dumbbell Hip Thrust, Hamstring Walkout, Band-Assisted Chin-Up, Negative Chin-Up and
      Close-Grip Push-Up. *(Manual, round 1.)*
- [ ] *(Round 2, manual.)* Searching "bent over dumbbell row" picks Dumbbell Bent-Over Row. *Automated
      only so far: release gate 8 and `home-catalog-additions-2.test.js`.*
- [ ] *(Round 2, manual.)* Swap on Close-Grip Bench Press offers Close-Grip Push-Up. *Automated only so
      far: release gate 8 and `exercise-substitution.test.js`.*

**PWA / cache**
- [x] Close the app fully, reopen (online): still signed in; the unfinished workout, its replacements and
      logged sets are kept.
- [~] Airplane mode: sets log offline in an already-open workout and survive closing the app and
      reconnecting; **reopening the closed app offline fails** (QA-12, roadmap §10.19). Completing a
      workout offline and its sync: not yet verified.
- [~] Claude checks the HTTP cache headers of the deployed pages and scripts at the same time
      (read-only) and reports them with the results. *Scripts checked 2026-12-05 (`program-variants.js`:
      `public, max-age=0, must-revalidate`); pages still to check alongside the device test.*

## 4. Afterwards

- The account is the permanent QA account for current and future end-to-end tests (for the Phase 7
  "normal paying member" test it must **not** be the owner account; this one qualifies). Its workouts
  are test data. The onboarding funnel events carry no user id, so they can't be filtered today:
  **excluding QA-account activity from business and acquisition analytics is a tracked future
  improvement** (roadmap 4.3.9H notes).
- Deleting the account or its data later is a write and needs approval.
