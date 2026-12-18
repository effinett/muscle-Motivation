# Explicit deployment identity: production-safe rollout (PR #218, owner correction 2026-12-17)

> **Status: plan only.** Claude changed no Vercel setting, environment variable, deployment or
> credential. Every step marked **Owner** needs the owner, and the merge needs the owner's approval.

## What changes

`api/_environment.js` decides each API route's environment from the deployment's own variables.
Before this correction it treated an **absent** `VERCEL_ENV` as production, a fail-open. After it:

| Deployment metadata | Result |
|---|---|
| `VERCEL_ENV=production`, no credential provably of another project, no QA marker | production (every route as today) |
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
3. **Production credentials are production's.** The production `SUPABASE_URL` is
   `https://igzvphmhyrdjjvzbxnuh.supabase.co`, and the service-role key, if it is JWT-format, belongs to
   that project. This is already true by construction. It is read from the variable names only, and
   nobody prints a value.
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
