# Vercel Preview environment — exposure assessment and remediation plan (owner round 4 WP3, 2026-12-17)

**Status: PLAN ONLY.** No environment variable, deployment, alias, protection setting or credential
was read, changed, rotated or deleted. No secret values were retrieved. Every step in §4–§6 is an owner
action (§3: env vars, deployment config, deletes and credentials need explicit approval).

## 1. Current state (as recorded by the owner, round 4)

The same entries are scoped to **Preview and Production**:

- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
- `STRIPE_PUBLISHABLE_KEY` (also Development)
- `STRIPE_PRICE_MEMBERSHIP`, `STRIPE_PRICE_GLUTE`, `STRIPE_PRICE_MUSCLE_GAIN`, `STRIPE_PRICE_FAT_LOSS`
- `ANTHROPIC_API_KEY`, `USDA_API_KEY`

`ROUTINE_ADMIN_USER_IDS` is scoped separately.

## 2. What this means — exposure, not evidence of access

**Exposure risk (certain, by configuration).** Vercel builds a Preview deployment for every pushed
branch. Each one runs this repository's `api/*` functions **with the production credentials** above. So,
from any branch, including one an agent pushed:

- code runs with the **Supabase service role** (RLS bypassed) against the production database;
- code runs with the **live Stripe secret key**: create checkout sessions, read customers, issue
  refunds if the code asks;
- a preview's `/api/stripe-webhook` holds the real webhook secret, so a replayed genuine Stripe event
  sent to a preview URL would verify and write purchases into production;
- code spends the paid **Anthropic** key and the **USDA** key quota;
- the client pages served from a preview talk to production Supabase. That is fixed in code by #218 once merged.

Preview URLs are guessable in form (`<project>-git-<branch>-<scope>.vercel.app`) and are public unless
Deployment Protection is on.

**Evidence of access (unknown).** Nothing reviewed so far shows that any preview was misused, that
any secret left Vercel, or that production data was touched from a preview. That is unverified rather
than confirmed safe: no logs were read. §6 lists what would establish it.

**Code-level mitigation already prepared (#218, not merged).** `api/_environment.js` makes every route
answer 503 on a Preview without a valid QA identity, and the client config disables itself on unknown
hosts. That is **defence in depth, not containment**:

- it protects only deployments built from code that contains it;
- a branch that removes the guard gets the secrets back;
- deployments built before the merge are unaffected.

Containment is the env scope itself (§4).

## 3. Target state

| Variable | Production | Preview | Development |
|---|---|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | production | **QA project only** (none until one exists) | QA or none |
| `SUPABASE_SERVICE_ROLE_KEY` | production | **none** (a QA service key only if a QA project exists) | none |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | live | **none** (QA payments are disabled by #218) | none |
| `STRIPE_PUBLISHABLE_KEY` | live | none | a **test-mode** key, or none |
| `STRIPE_PRICE_*` | live | none | none |
| `ANTHROPIC_API_KEY` | production | **none** (paid AI is disabled in QA) | none |
| `USDA_API_KEY` | production | none (or a separate free key, if QA search is ever wanted) | none |
| `MM_ENVIRONMENT` / QA identity | — | `qa` + the QA project ref (per `docs/qa-environment-boundary.md`) | — |
| `ROUTINE_ADMIN_USER_IDS` | production | QA fixture ids only (`scripts/qa-fixture-accounts.json`) | — |

Rules:

- Production credentials exist only in Production.
- Preview has no service role, no live Stripe and no paid AI.
- QA gets its own synthetic project and config, with no customer data and no spending.
- An empty Preview is safe by design: with #218 merged, every route answers 503 and every page shows
  "not connected".

## 4. Remediation sequence (each step needs the owner's approval)

**Step 0 — inventory (read-only).** Vercel → Project → Settings → Environment Variables. Record, for
each name, its scopes and *last updated* date. Do **not** reveal values. Also record:

- Settings → **Deployment Protection**: the current mode for Preview;
- Settings → **Git**: whether every branch builds a Preview;
- Deployments filtered to *Preview*: the count and the oldest date.

**Step 1 — containment first (fast, reversible).** Turn on **Deployment Protection → Vercel
Authentication** for Preview deployments (Standard Protection), if it is not already on. Every preview
URL, including **old deployments, branch aliases and per-deployment URLs**, then requires a Vercel login
of a team member. This is the only step that also covers previews that already exist. Confirm the
production domains (`musclemotivation.fit`, `www.musclemotivation.fit`) stay public.

**Step 2 — remove Preview from production secrets.** For each shared entry in §1, edit it and **untick
Preview** (and Development where §3 says none). Production stays ticked and unchanged, so production
needs no redeploy and its values are untouched. Do the service role, Stripe secret, webhook secret and
Anthropic key first.

**Step 3 — existing previews keep their old env.** Vercel fixes a deployment's environment at build
time. Unticking Preview does **not** remove the secrets from previews already built, and their
URLs stay reachable:

- per-deployment `…-<hash>-….vercel.app` URLs;
- `…-git-<branch>-….vercel.app` branch aliases, which point at the latest build of that branch.

Choose one:

- **3a (preferred):** keep Deployment Protection on (Step 1). Old previews are then reachable only by
  team members.
- **3b:** delete preview deployments built before Step 2, after listing them (Deployments → filter
  Preview → before the date). Deletion is irreversible and needs its own approval. It removes the
  per-deployment URL. Check each branch alias afterwards: whether it moves to another remaining deployment
  of that branch or stops resolving has not been verified here.

Production deployments and the production domains are not touched by either option.

**Step 4 — Development scope.** `vercel env pull` writes Development values to `.env.local`. Point
Development at test-mode Stripe or nothing, and at QA Supabase or nothing.

**Step 5 — QA later.** Only after a QA Supabase project exists (a separate approval; none is created
by this plan): add the QA values to Preview per `docs/qa-environment-boundary.md` and run
`scripts/qa-preflight.js`.

## 5. Verification after each step

- **Step 1.** An old preview URL opened in a private window asks for a Vercel login. Production loads normally.
- **Step 2.** The env var list shows the §1 names with Production only (values never displayed). A
  **new** preview's function logs show no production calls. With #218 merged, `/api/usda-search` on that
  preview returns 503 `Not available in this environment`.
- **Step 3.** Every listed old preview URL is either login-gated (3a) or 404 (3b).
- **Production smoke test (read-only).** Signed in on the production domain: Home, Train and Nutrition
  search work. No purchase is made to test.

## 6. Credential-rotation decision criteria

Rotation has a cost:

- a service-role or webhook-secret change needs a coordinated production redeploy;
- Stripe secret rotation can interrupt checkout if it is mistimed.

So decide from evidence. **Rotate the specific credential if any of these is true:**

1. A preview was built from code not authored or reviewed by the owner (an outside fork, an unknown
   collaborator or an unreviewed agent branch) **and** that preview was reachable without login.
2. Logs show preview function invocations of credentialed routes from unknown callers:
   - Vercel runtime logs, filtered to Preview (retention on the Hobby plan is short, so check soon);
   - Supabase API logs showing service-role requests from non-production origins;
   - Stripe → Developers → Logs showing API calls not explained by production traffic;
   - Anthropic console usage that production traffic does not explain.
3. A secret value ever appeared in a build log, a client bundle, a PR, a chat or a screenshot.
4. Team or Git-integration membership changed during the exposure window (since the variables were
   scoped to Preview).
5. A preview URL was shared outside the team.

**If none is true:** rotation is optional. It is recommended for `SUPABASE_SERVICE_ROLE_KEY` and
`STRIPE_WEBHOOK_SECRET` as hygiene after Step 2, given the length of the exposure window. Do it at a
planned time with a production redeploy, and verify checkout and the webhook in Stripe test mode first.
`SUPABASE_ANON_KEY`, `STRIPE_PUBLISHABLE_KEY` and the `STRIPE_PRICE_*` ids are public by design and need
no rotation.

## 7. Open owner questions

- Is Deployment Protection already on for Preview? Step 1 may already be done.
- Does the production runtime receive `VERCEL_ENV`? The owner reports System Environment Variables are
  enabled (2026-12-17); the connector response did not show that field, so it is not yet verified at runtime.
  #218 no longer treats an absent `VERCEL_ENV` as production (owner correction 2026-12-17): it disables every
  route instead. Its merge is gated on the runtime check in `docs/security/environment-identity-rollout.md`.
- Should every branch build a Preview at all? Alternatively, the owner can restrict preview builds
  (Settings → Git → Ignored Build Step), or rely on Deployment Protection.
