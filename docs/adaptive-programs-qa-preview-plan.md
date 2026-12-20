# Adaptive Programs — isolated flags-on QA preview plan (WP7, 2026-12-17)

> **Status: PLAN ONLY.** No environment, project, deployment, credential, flag or data was created or
> changed for this plan. Each owner step in §9 needs its own approval.
>
> **What is in scope.** The flags are switched on only in a throwaway QA build, against an isolated
> database that holds synthetic data. Production keeps `ADAPTIVE_EQUIPMENT_GATE = false` and
> `PROFILE_EQUIPMENT_CHECKLIST = false`.
>
> **What is out of scope.** Customer data, production activation, paid services, and the Design 2.0 / TX-2
> work.

## 1. Why a default preview is not isolated

Today a Vercel preview of any branch would talk to **production**.

- **Browser client.** The Supabase project is hard-coded:
  - `supabase.js` sets `SUPABASE_URL = 'https://igzvphmhyrdjjvzbxnuh.supabase.co'`, with the anon key
    beside it;
  - `analytics-core.js` posts to the same project's `funnel_events`;
  - the CSP in `vercel.json` allows `connect-src` only to that host;
  - `app.html`, `profile.html` and `nutrition.html` preconnect to it.
- **Server routes (`api/*`).** These read `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_*`,
  `ANTHROPIC_API_KEY`, `USDA_API_KEY` and `ROUTINE_ADMIN_USER_IDS` from the Vercel environment.
  - If the **Preview** scope holds the production values, a preview's API routes act on production
    with the service role.
  - This session cannot see the Vercel environment. **The owner must confirm the Preview scope before any
    QA build exists (§9, O2).**
- **Flags.** The flags are literals in `workout.html` (line 3221) and `profile.html` (line 903). Four
  tests already pin them to `false`:
  - `equipment-free-picks.test.js`
  - `profile-equipment.test.js`
  - `ready-for-weights.test.js`
  - `today-setup.test.js`

  A flags-on build therefore fails `verify` by design. That failure is the guard that keeps it out of
  `main`.

## 2. Environment identity

> **Superseded in part (2026-12-17, round 3).** The value-editing "QA ONLY" commit below is replaced by
> the environment boundary in draft #218: `app-config.js`, `scripts/qa-preflight.js` and
> `docs/qa-environment-boundary.md`. A QA build now only adds an uncommitted overlay, script tags, one
> reviewed host and a host-scoped CSP rule. Flags-on behaviour and the never-merge rule are unchanged.

- **Branch.** One throwaway branch, `qa/adaptive-preview-<date>`, cut from the integration candidate:
  main, then #203, #214, and #216 in its synthetic configuration.
- **What the branch changes.** It differs from the candidate in exactly one commit, labelled
  `QA ONLY — never merge`:
  - both flags set to `true`;
  - the QA project's URL and anon key in `supabase.js` and `analytics-core.js`;
  - CSP `connect-src` and the preconnects pointed at the QA host;
  - a visible "QA PREVIEW, synthetic data" banner, so no tester mistakes it for the product.
- **Guards.**
  - No PR is opened from this branch to `main`.
  - If one is opened by mistake, the four flag tests plus `app-nav.test.js`, `sw-policy.test.js` and
    `sw.test.js` fail, because they pin the production host.
- **Identity check.** A tester confirms all three before every session:
  - the banner is showing;
  - the host is `*-git-qa-adaptive-preview-*.vercel.app`;
  - DevTools or the network log shows requests going only to the QA Supabase host.

## 3. Database isolation

- **A separate Supabase project.** Call it `mm-qa`. It must be a different project from production,
  never a schema or branch inside the production project.
- **Rebuild.** Build it from the repository, in the order in `supabase/README.md`:
  1. `baseline`;
  2. `migrations/`;
  3. the five applied files that have not moved yet (see `docs/adaptive-programs-p182-reconciliation.md`
     §2):
     - release 3, `8a87219b…`;
     - p5_1, `7d4feb78…`;
     - p5_2, `99a31f29…`;
     - p5_3, `a7489f1f…`;
     - **p5_4 from #182, `1b5bfc13…`.** Never use main's stale `1c2ebbb2…`;
  4. then, for the ramp, p6_1 (`supabase/pending/phase_439h_p6_1_workouts_prescription.sql`). Applying
     it to **QA only** still needs approval.

  This replay runs in QA, never in production. Production stays untouched.
- **Catalog data.** The catalog comes from the repository's 187-row fixture. Its sorted-id md5
  `77ff364e…` equals the production record.
- **Release 4 only on request.** Add release 4 (`aab8a0d5…`) only for a release-4 pass, and only after
  the QA fingerprint read it requires.
- **Production-safety check.** Before any test, a read-only check in the QA SQL editor confirms all of
  the following:
  - the project ref is not `igzvphmhyrdjjvzbxnuh`;
  - `public.profiles` has synthetic accounts only;
  - `purchases` has only the fixture rows.

## 4. Synthetic users and entitlement fixtures

All accounts use a QA-only email domain the owner controls, or Supabase Auth's admin "create user". There
is never a real person's address and never a real customer's data.

Entitlement follows the p5_1 policy:

- a `purchases` row with `status` of `active` or `past_due`;
- the row's product is either the Program slug, or `ai_membership` with the Program published and
  `included_with_membership`;
- the webhook maps `trialing` to `active`.

Fixture rows are written in QA only, with QA's service role, from a script in the QA branch. There are no
Stripe calls.

| Account | Profile | `purchases` row | Expected |
|---|---|---|---|
| QA-P1 | beginner, 3 d, dumbbells + adjustable bench + bands + door anchor, 60 min | `ai_membership` active | home variants and ramp |
| QA-P2 | intermediate, 4 d, same kit | `muscle_gain` active (buyer) | home variants, no ramp |
| QA-P3 | beginner, 3 d, bands only | `ai_membership` active | blocked below the home minimum, with a clear message |
| QA-P4 | any | none (free) | no variant rows, no adaptive session |
| QA-P5 | any | `ai_membership` canceled (lapsed) | as P4 |
| QA-P6 | any | `ai_membership` past_due | as P1 |
| QA-P7 | any | `fat_loss_blueprint` active (other Program) | no Muscle Gain variants |
| QA-P8 | gym profile, intermediate | `ai_membership` active | gym plan unchanged |
| QA-T | trial: `ai_membership` active, written as the webhook would write a trial | | as P1 |

The fixture script should use these as the 13 private home Routines and variant mappings:

- `benchmarks/muscle-gain-home-applied-p5_4.json`;
- the p5_4 replay in §3.

## 5. Flags and configuration

- Only the two flags change, and only on the QA branch.
- `NUTRITION_WRITE_BOUNDARY` and the other `api/*` behaviour switches keep production defaults.
- **Unset in QA:**
  - `ANTHROPIC_API_KEY`, so AI Quick Log fails closed (no paid API);
  - `USDA_API_KEY`, so food search degrades. Nutrition checks are limited to manual entry.
- **Stripe** is test mode only, or left unset: checkout is not exercised, because entitlements come from
  fixtures.
- **`ROUTINE_ADMIN_USER_IDS`** lists no real user.
- **`SITE_URL`** is the QA preview URL.

## 6. Credential isolation

- The QA project has its own anon key and service-role key.
- The service-role key lives only in the owner's QA environment: a Vercel Preview variable **scoped to
  the QA branch**, or the owner's local shell for the fixture script.
- It is never in the repository, a PR, chat or a log.
- No production key is copied into QA.
- Claude Code never receives a key. Fixture loading is either the owner's step or uses
  `request_credential` for the QA host only, if Effi chooses that.

## 7. Deployment, pre-open verification, rollback and cleanup

**Deploy.** A push of the QA branch creates its Vercel preview. That is an owner-approved deployment to a
preview, never a promotion. Nothing is promoted to production.

**Before opening it to testers**, check each of these:

1. `npm run verify` on the candidate branch, without the QA commit, is green.
2. On the QA branch, the only failures are the expected host and flag pins.
3. The §2 identity check passes.
4. The §3 production-safety read passes.
5. Each fixture account signs in, and its expected row count matches §4.
6. The production project shows no new auth users, workouts or `funnel_events` during a smoke run. The
   owner reads the counts before and after.

**Rollback.**
- Delete the QA deployment or the QA branch. Deleting needs approval.
- Production is unaffected throughout: its flags never changed.

**Cleanup.**
- Pause or delete the QA project, or keep it for the next certification.
- Rotate the QA keys if they were shared.
- Delete the QA branch.

Every delete is an owner action.

## 8. Costs and permissions

**Expected cost is $0.**
- A Vercel Hobby preview deployment is part of the current plan.
- A second Supabase project costs nothing only if the organization's current plan has a free project
  slot. **The owner confirms that first; if it would cost anything, stop. No purchase.**
- Fallback: a local Supabase CLI stack in Docker, for desktop-browser checks only. Phone and PWA checks
  need HTTPS on a reachable host. Exposing a local stack for that is a separate decision.

**Permissions.** No new GitHub, Supabase or Vercel permission for Claude Code. No Stripe change. No
change to production authentication.

## 9. Now vs. owner actions

**Done now, in the repository:**
- this plan;
- the device checklist;
- the applied-rows fixture;
- the p6_1 SQL (not applied);
- the synthetic 193-row catalog test;
- the flag pins that keep a QA build out of `main`.

**Possible next, with approval:** draft the QA-only commit and the fixture script on a branch that is
never deployed.

**Owner actions**, each separately approved:

| # | Action |
|---|---|
| O1 | Confirm a free Supabase project slot, then create `mm-qa`. |
| O2 | Read the Vercel Preview environment scope. Confirm no production service-role key, Stripe live key or Anthropic key is exposed to preview builds. Add the branch-scoped QA variables. |
| O3 | Approve the QA rebuild order in §3, including p5_4 `1b5bfc13…` and p6_1, for QA only. |
| O4 | Approve the QA-only commit and its preview deployment. |
| O5 | Run or approve the fixture script. |
| O6 | Run the device sequence in §10 and record the results. |
| O7 | Clean up (§7). |

## 10. Executable device-certification sequence

Steps refer to `docs/adaptive-programs-device-certification.md`, sections 1–14. Run them in this order.
Record the device, OS, browser and app version for each run.

1. **Desktop smoke test** (QA-P1, Chrome)
   - Run §1 at 30, 45, 60 and 90 min.
   - Run §2 (standard session) and §3 (cannot fit).
   - Confirm the network only reaches the QA host.
2. **iPhone Safari** (QA-P1): §1, then §9 (equipment, Swap and picker), then §11 (beginner ramp):
   - start a session and complete it with at least ⅔ of the primary sets;
   - confirm that one qualifying exposure is recorded;
   - swap a primary for a direct or close match: it still counts;
   - remove a primary: it does not count.
3. **iPhone PWA** (QA-P1, Add to Home Screen)
   - §4 (reopen): close the app fully mid-workout, then reopen.
   - §6 (rest timer): background the app, lock the screen, return.
4. **Cross-device** (QA-P1, iPhone and desktop)
   - §5: start on the phone, resume on the desktop, log a set on each.
   - Confirm a single workout with no duplicate rows.
5. **Interrupted writes** (QA-P2)
   - §7: airplane mode during Start, during a set save, and during Finish.
   - Reconnect, then confirm no duplicate workout, no lost set and no double progression.
   - §8: offline logging and reconnect.
   - Today's known limit is QA-12: a fully closed app cannot reopen offline (#180). Record that as known,
     not as new.
6. **Progression** (QA-P2): §12. Change the length, then confirm the next suggestion judges the last
   session by its own saved `target_sets` (#213).
7. **Entitlement**: §10, run with each of these accounts:
   - QA-P4, QA-P5 and QA-P7 are denied;
   - QA-P6 and QA-T are allowed;
   - QA-P3 is blocked with its message;
   - QA-P8's gym plan is unchanged.
8. **Android Chrome and PWA** (QA-P1): §14 (VD-C), install the PWA, then repeat steps 2–4.
9. **Flags off and rollback**: §13.
   - Deploy the same candidate without the QA commit, still against QA.
   - Confirm adaptive sessions disappear and the saved history stays readable.
   - Confirm a workout started with the flags on still opens.

**Pass** means every step passes on every device. Any **Fail** blocks activation and is recorded with its
step number. Nothing here certifies production, and activation keeps its own gates (roadmap 4.3.9H
Phase 6).
