# Dedicated test account — mobile workout and Swap test

> **Status: instructions only (2026-12-04).** No account has been created and no data written. The one
> production write it needs (step 2) waits for the owner's explicit approval, like every data write.
> Purpose: the end-to-end mobile workout and Swap test still outstanding from the Phase 3 catalog
> release (roadmap 4.3.9H), run on an account that is not a real customer's, with no payment.

## 1. Create the account (Effi, on the phone, about 5 minutes)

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
-- Owner-approved test membership (no payment). Reversible: delete this one row.
insert into public.purchases (user_id, product, status, stripe_session_id)
select id, 'ai_membership', 'active', 'manual-test-account-2026-12'
from auth.users
where email = '<test address>'
returning id, user_id, product, status;
```

- It goes through the same entitlement rule as every member (product + status), so the test sees
  exactly what a paying member sees. It never touches Stripe, so there's no customer, invoice or
  webhook event. The billing card on Profile may show no subscription; that is expected.
- **Approval needed:** a production data write. On "approve the test membership row", Claude runs it
  once, then reads the row back and confirms the account sees membership content.
- **Removal:** `delete from public.purchases where stripe_session_id = 'manual-test-account-2026-12';`
  (also a write, on approval).

## 3. The test (from the installed app)

Tick each item; note anything odd with a screenshot.

**Workout**
- [ ] Train → Muscle Gain → start the Program; today's session loads with exercises, sets and reps.
- [ ] Change today's length (30 / 45 / 60 / 90): the session changes, and a different length
      applies to today only.
- [ ] Log at least three exercises: weight, reps, a set marked done; rest timer runs.
- [ ] Finish the workout: the completion screen, then History shows it with the right exercises.
- [ ] Next session of the same exercise: the progression suggestion appears and makes sense.

**Swap** (open an exercise → Swap exercise)
- [ ] Bench Press: "Best matches" lists close pressing alternatives, including Dumbbell Press and
      the new Dumbbell Floor Press.
- [ ] Lat Pulldown: Band Lat Pulldown is a best match; rows are listed apart under "Related
      exercises" with the "different movement" hint.
- [ ] Standing Calf Raise: Standing Dumbbell Calf Raise and Standing Bodyweight Calf Raise appear
      (the list shows the top five).
- [ ] Leg Curl: Slider Leg Curl appears beside the machine curls.
- [ ] Face Pull: no "Best matches"; Band Pull-Apart, Reverse Pec Deck and Rear Delt Fly under
      "Related exercises".
- [ ] Add Front Raise with the exercise picker, then Swap it: the "nothing in the library is a genuine
      replacement" note and no list.
- [ ] After a swap, the replacement starts without the old exercise's weight (no weight carried over).
- [ ] Exercise picker search finds each of the 10 Phase 3 additions by name: Band Lat Pulldown, Band
      Leg Extension, Brisk Walk, Dumbbell Floor Press, Dumbbell Pullover, Single-Leg Bodyweight Calf
      Raise, Single-Leg Dumbbell Calf Raise, Slider Leg Curl, Standing Bodyweight Calf Raise, Standing
      Dumbbell Calf Raise.

**PWA / cache**
- [ ] Close the app fully, reopen: still signed in; today's session unchanged.
- [ ] Airplane mode briefly: the app shows its offline state and doesn't show stale data as new.
- [ ] Claude checks the HTTP cache headers of the deployed pages and scripts at the same time
      (read-only) and reports them with the results.

## 4. Afterwards

- The account stays as the designated test account (for the Phase 7 "normal paying member" test it
  must **not** be the owner account; this one qualifies). Its workouts are test data; analytics funnel
  events carry no user id, so nothing to clean there.
- Deleting the account or its data later is a write and needs approval.
