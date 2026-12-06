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

> **Progress (owner, 2026-12-05): IN PROGRESS — not complete.** Verified on the QA account so far:
> membership activation and Program access; Muscle Gain activation; all four duration previews, with
> exercises and sets changing appropriately; Bench Press Swap recommendations and a successful swap to
> Dumbbell Press, keeping sets and rep range; the rest timer stays visible while scrolling; workout
> completion and history (all 10 sets with weights and reps saved); the Home weekly workout counter
> updated; the Program advanced from Upper A to Lower A; the next workout went back to the usual
> 60 minutes (by design: a Train length applies to one session); previous exercise history retrieved;
> progression kept the previous weight when the prescribed sets increased; Bench Press and Dumbbell
> Press histories stayed separate. No defect found in these; four UX findings and one Swap ranking issue
> recorded as QA-01…QA-05 (roadmap §10.16c and §10.17).

**Workout**
- [x] Train → Muscle Gain → start the Program; today's session loads with exercises, sets and reps.
- [x] Change today's length (30 / 45 / 60 / 90): the session changes, and a different length
      applies to today only.
- [x] Log at least three exercises: weight, reps, a set marked done; rest timer runs.
- [x] Finish the workout: the completion screen, then History shows it with the right exercises.
- [x] Home's weekly workout counter updates, and the Program moves to the next session (Upper A → Lower A).
- [x] Next session of the same exercise: the progression suggestion appears and makes sense.

**Swap** (open an exercise → Swap exercise)
- [~] Bench Press: "Best matches" lists close pressing alternatives, including Dumbbell Press and
      the new Dumbbell Floor Press. *Swap to Dumbbell Press worked; flat Dumbbell Press ranks below the
      barbell incline and decline presses (QA-02, roadmap §10.16c).*
- [ ] Lat Pulldown: Band Lat Pulldown is a best match; rows are listed apart under "Related
      exercises" with the "different movement" hint.
- [ ] Standing Calf Raise: Standing Dumbbell Calf Raise and Standing Bodyweight Calf Raise appear
      (the list shows the top five).
- [ ] Leg Curl: Slider Leg Curl appears beside the machine curls.
- [ ] Face Pull: no "Best matches"; Band Pull-Apart, Reverse Pec Deck and Rear Delt Fly under
      "Related exercises".
- [ ] Add Front Raise with the exercise picker, then Swap it: the "nothing in the library is a genuine
      replacement" note and no list.
- [x] After a swap, the replacement starts without the old exercise's weight (no weight carried over);
      sets and rep range are kept, and the two exercises' histories stay separate.
- [ ] Exercise picker search finds each of the 10 Phase 3 additions by name: Band Lat Pulldown, Band
      Leg Extension, Brisk Walk, Dumbbell Floor Press, Dumbbell Pullover, Single-Leg Bodyweight Calf
      Raise, Single-Leg Dumbbell Calf Raise, Slider Leg Curl, Standing Bodyweight Calf Raise, Standing
      Dumbbell Calf Raise.
- [ ] Catalog release 2 (live 2026-12-05): picker search finds Dumbbell Bent-Over Row, Floor Dumbbell
      Pullover, Dumbbell Hip Thrust, Hamstring Walkout, Band-Assisted Chin-Up, Negative Chin-Up and
      Close-Grip Push-Up; searching "bent over dumbbell row" picks Dumbbell Bent-Over Row; Swap on
      Close-Grip Bench Press offers Close-Grip Push-Up.

**PWA / cache**
- [ ] Close the app fully, reopen: still signed in; today's session unchanged.
- [ ] Airplane mode briefly: the app shows its offline state and doesn't show stale data as new.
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
