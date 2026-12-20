# Explicit deployment identity: production-safe rollout (PR #218, owner correction 2026-12-17)

> **Status: plan only.** Claude changed no Vercel setting, environment variable, deployment or
> credential. Every step marked **Owner** needs the owner, and the merge needs the owner's approval.

## What changes

`api/_environment.js` decides each API route's environment from the deployment's own variables.
Before this correction it treated an **absent** `VERCEL_ENV` as production, a fail-open. After it:

| Deployment metadata | Result |
|---|---|
| `VERCEL_ENV=production`, `SUPABASE_URL` (when set) exactly the pinned production endpoint, no service-role key whose decoded `ref` claim is another project, no QA marker | production (every route as today) |
| `VERCEL_ENV=preview`/`development` + a complete QA identity (`MM_ENVIRONMENT=qa`, `MM_QA_PROJECT_REF`, matching URL and JWT service-role key, no production-only secret) | qa (`database`, `logs` only) |
| `VERCEL_ENV` absent, empty, mis-cased or unknown; anything inconsistent | disabled: every guarded route answers 503 |

**The risk this creates.** If the production runtime did not receive `VERCEL_ENV`, every API route would
answer 503 after the merge. Checkout, the Stripe webhook, AI Quick Log, USDA search, the nutrition write,
the program guide, routine admin and the client-error sink would all stop. That is why the merge is gated
on the check below, and not on a configuration screen alone.

## Evidence so far (partial; do not treat as complete)

- The owner reports Vercel system environment variables are enabled (2026-12-17).
- The Vercel connector response read on 2026-12-17 did **not** include the auto-expose field, so the
  repository holds no runtime proof yet.
- Vercel documents that `VERCEL_ENV` is set for builds and serverless functions when system variables are
  exposed. This plan still asks for the runtime proof, because a missing value fails closed.
- **Preview runtime proof — PASSED 2026-12-18** (owner, PR #218 comment 7842039547). On the existing
  protected Preview of head `b0d60612d8e21792e7559f355ed18a1703196d27` (`dpl_4Gi7ePu7TrxqDz77YEzpZkAGLaQW`),
  `GET /api/usda-search` answered `This deployment is not connected.`, and the scoped runtime log read
  `environment guard: disabled (VERCEL_ENV=preview without MM_ENVIRONMENT=qa); "external" refused`. System
  identity reaches a Preview function. No share link, redeploy or configuration change.
- **Vercel metadata read-back (owner, 2026-12-18, #179 comment 7844913043).** `SUPABASE_URL` is
  Production-only and of the sensitive type. No project entry named `MM_ENVIRONMENT`, `MM_QA_PROJECT_REF`
  or `VERCEL_ENV` exists, so nothing overrides the system variable and Production carries no QA marker
  (gate step 4). Values were not decrypted, so the URL's value is still for the owner to confirm (step 3).
- **Production configuration compatibility — VERIFIED 2026-12-20** (the separate diagnostic release, PR #222,
  merged by ChatGPT after exact-head verification; ordinary Git-triggered production deployment). Evidence:

  | Item | Value |
  |---|---|
  | `main` commit (merge of #222) | `af049ead27774947b008d455c202fa5e656effd5` |
  | Production deployment | `dpl_Ew6XLJhdXJq1wJVrgjstV7JxVUn4` |
  | Diagnostic verdict | `WOULD_PASS` |
  | `vercel_env` | `production` |
  | Reviewed guard sha256 / `guard_reviewed` | `8a90454c3d045bc4e03368df9c42cfcee77843ec17b2e1776cb47231c45d0af6` / `match` |
  | Diagnostic sha256 | `a4226b7665b9bbec7446a7204c207b361fdc283bdd2fa19524423205cde502ab` |
  | Checks | all eight passed: `guard_identity`, `deployment_identity`, `endpoint_pinned`, `keys_present`, `key_claims`, `no_qa_markers`, `guard_decision`, `capabilities` |
  | Missing variables | none |
  | Live request | one unauthenticated production request returned the expected `Not authenticated` |

  **What this proves, and what it does not.** Three different properties; only the first is proven:

  1. **Configuration compatibility — proven.** On that production deployment the reviewed guard, given the
     production runtime's own variables, *would* decide `production` and allow all five capabilities, so the
     #218 merge will not turn production routes into 503s, as long as the configuration is unchanged.
  2. **Database connectivity — not proven by this evidence.** The diagnostic makes no network or database call,
     and the live request stopped at the authentication check before any Supabase request. Connectivity is
     shown by the ordinary app working in production, and is re-checked in "Merge and watch" below.
  3. **Cryptographic credential verification — not performed, by design.** `key_claims` reads JWT `ref` and
     `role` claims **without** checking a signature, or only the `sb_` key prefix. It catches a key pasted from
     the wrong project; it does not prove a key is genuine or valid. Supabase verifies keys against the
     pinned host on each request.

  The evidence describes deployment `dpl_Ew6XLJhdXJq1wJVrgjstV7JxVUn4` only. Any Production variable change
  after it needs a new read before the #218 merge.
- **Still not proven:** the Preview check on the refreshed #218 release-candidate head. The 2026-12-18 Preview
  proof is for an earlier head; the release candidate needs a fresh, equivalent protected Preview check.

## Gate before merge (Owner)

1. **Setting.** Vercel → Project → Settings → Environment Variables: "Automatically expose System
   Environment Variables" is on.
2. **Runtime proof on a protected Preview.** The PR #218 branch builds a Preview automatically, with no
   change by anyone. Open any API route on that Preview through Deployment Protection, for example
   `GET /api/usda-search`. With no QA identity it must answer **503**. Then read the function's runtime log
   line `environment guard: disabled (...)`:
   - `VERCEL_ENV=preview without MM_ENVIRONMENT=qa` → the runtime **receives** `VERCEL_ENV`. Pass.
   - `VERCEL_ENV absent: deployment identity unknown` → it does **not**. Stop. Do not merge; fix the
     setting first.

   The log names variables only, never values.
3. **Production endpoint equals the pin.** Since the 2026-12-18 correction, a production deployment runs
   only when its `SUPABASE_URL` is exactly `https://igzvphmhyrdjjvzbxnuh.supabase.co`, character for
   character (one trailing `/` is allowed; any other host, custom domain, path, port — **including an
   explicit `:443`** — letter case, query, fragment or whitespace answers 503 everywhere; proposed
   2026-12-18, see `docs/security/production-compatibility-probe.md`). The owner confirms in the
   Vercel screen that the Production value is that URL, without copying it anywhere. The service-role key's
   decoded `ref` claim, if it is JWT-format, must be that project; this is a consistency check on an
   unverified claim, not proof of the key's origin.
3a. **Production compatibility evidence — DONE 2026-12-20.** The staged probe and the report-only mode were
   both rejected; #218 stayed fail-closed and unchanged. Steps 3 and 4 were evidenced by the separate
   diagnostic-only release (PR #222, `docs/security/production-compatibility-diagnostic.md`): `WOULD_PASS`
   on `dpl_Ew6XLJhdXJq1wJVrgjstV7JxVUn4`, every check passed (see "Evidence so far"). The release candidate
   removes the diagnostic, and its test fails if the diagnostic or its hook remains anywhere.
4. **Production carries no QA marker.** `MM_ENVIRONMENT` is unset or `production`, and `MM_QA_PROJECT_REF`
   is unset in the Production scope.

## Merge and watch (Owner)

1. Merge in a quiet window. Vercel deploys `main`.
2. Within five minutes, check production:
   - load the app;
   - search a food, which exercises `external`;
   - open a Program guide, which exercises `database`;
   - read the runtime logs. There must be **no** `environment guard:` line on production, and **no**
     `compat-diagnostic:` line from the new deployment (the diagnostic is removed by this release).
   - Searching a food and opening a Program guide while signed in is also the database-connectivity check:
     the diagnostic evidence did not cover it.
3. Do not start a real payment for this. The payment routes share the same guard result as the routes in
   step 2.

## Rollback (Owner)

- **Immediate.** Vercel → Deployments → the previous production deployment → "Promote" (Instant
  Rollback). Today that is the verified diagnostic release `dpl_Ew6XLJhdXJq1wJVrgjstV7JxVUn4` (`af049ea`),
  unless another production deploy lands first: it serves the app exactly as before #218, with only the
  observational log line. No code change and no data change: the guard holds no state.
- **Then** revert the #218 merge commit through a PR (`git revert -m 1 <merge>`). That returns `main` to
  `af049ea`'s tree, the state that was verified in production.
- No database, Stripe or credential change is involved in either direction.

## Not part of this rollout

- Historical preview deployments built before the 12 variables became Production-only.
- The hard-coded browser backend values (`supabase.js`). These remain risks, tracked in
  `docs/security/vercel-preview-security-plan.md`.
- Credential rotation, deployment deletion and GitHub ruleset changes. Each is a separate owner decision.
