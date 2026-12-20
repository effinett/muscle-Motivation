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
- **Still not proven:** production runtime identity. The proof above is for that earlier head; the head
  after the 2026-12-18 endpoint correction needs a fresh, equivalent Preview check before any authorized
  rollout.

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
3a. **Production compatibility evidence (proposed 2026-12-20; separate review and authorization).** The staged
   probe and the report-only mode are both rejected. #218 stays fail-closed, unchanged. Evidence for steps 3
   and 4 comes from a **separate diagnostic-only release based on `main`**, which changes no access decision:
   `docs/security/production-compatibility-diagnostic.md`. Not run.
4. **Production carries no QA marker.** `MM_ENVIRONMENT` is unset or `production`, and `MM_QA_PROJECT_REF`
   is unset in the Production scope.

## Merge and watch (Owner)

1. Merge in a quiet window. Vercel deploys `main`.
2. Within five minutes, check production:
   - load the app;
   - search a food, which exercises `external`;
   - open a Program guide, which exercises `database`;
   - read the runtime logs. There must be **no** `environment guard:` line on production.
3. Do not start a real payment for this. The payment routes share the same guard result as the routes in
   step 2.

## Rollback (Owner)

- **Immediate.** Vercel → Deployments → the previous production deployment → "Promote" (Instant
  Rollback). No code change and no data change: the guard holds no state.
- **Then** revert the merge commit through a PR.
- No database, Stripe or credential change is involved in either direction.

## Not part of this rollout

- Historical preview deployments built before the 12 variables became Production-only.
- The hard-coded browser backend values (`supabase.js`). These remain risks, tracked in
  `docs/security/vercel-preview-security-plan.md`.
- Credential rotation, deployment deletion and GitHub ruleset changes. Each is a separate owner decision.
