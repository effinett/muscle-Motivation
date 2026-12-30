# QA environment boundary and preflight (roadmap 4.5-I, owner rounds 3 and 4, 2026-12-17)

> **Status (2026-12-30): a browser-only QA site exists.** https://muscle-motivation-qa.pages.dev (Cloudflare Pages,
> free plan) is built from branch `qa`, which is never merged. It uses the MM-QA Supabase project, made-up accounts
> and no server credential; its `/api/` addresses always answer 503. The Vercel QA project and the server half described
> below were not created. Every step marked **Owner** below needs its own approval. Production behaviour on the production hosts is unchanged: `app-config.test.js`
> and `benchmarks/qa-boundary-browser.js` pin it.

This replaces the "one QA-only commit that edits the hard-coded values" step in
`docs/adaptive-programs-qa-preview-plan.md` §2. A QA build differs from production only by **adding**
files; it edits no value in any shared file.

## 1. The boundary: `app-config.js` (browser) and `api/_environment.js` (server)

**Browser.** One module decides which backend a page talks to. Every page that loads `supabase.js` loads
`app-config.js` first (18 pages; `calculator.html` is never modified, see below). Three explicit states:

1. **production** — the host is `musclemotivation.fit` or `www.musclemotivation.fit` (normalized: case and
   one trailing dot). A QA overlay found there is ignored and logged, never used.
2. **qa** — the host is on `QA_HOSTS` (empty today; adding one is a reviewed change) **and** a QA overlay is
   loaded, passes `qaProblems()`, and lists this exact host in its own `hosts`.
3. **disabled** — everything else: localhost, local files, a Vercel preview, a look-alike host
   (`musclemotivation.fit.evil.example`), a host that is not a plain DNS name, a missing, partial,
   malformed or mismatched overlay. **No client is created, nothing is sent, and a red banner says so.**
   A non-production host never falls back to production (owner round 4).

`supabase.js` has no general fallback. Without `MMAppConfig` (only `calculator.html`, which may not be
edited) it connects **only on the two production hosts**, with the same values (pinned by test), and is
disabled everywhere else. `analytics-core.js` does the same: without `MMAppConfig` it sends only from a
production host. The `preconnect` hints in seven page heads name the production host; they open a
connection but send no request and no credential, so they are left as they are here. The QA build points them
at the QA database and refuses to build if any page still names the live one.

**Server.** Each API route decides its own environment from its own variables (`api/_environment.js`), so a
page cannot talk a route into anything. The first statement of every route is `allowRoute(res, <capability>)`:

| Environment | When | May use |
|---|---|---|
| production | `VERCEL_ENV=production` exactly; `MM_ENVIRONMENT` unset or `production`; `MM_QA_PROJECT_REF` unset; `SUPABASE_URL`, when set, exactly the pinned production endpoint, character for character with one optional trailing `/` (any other host, project, path, port — an explicit `:443` included — case, query, fragment, whitespace or malformed value is refused; owner corrections 2026-12-18); no JWT service-role key whose decoded `ref` claim is another project | everything (unchanged) |
| qa | `VERCEL_ENV` `preview` or `development`; `MM_ENVIRONMENT=qa`; `MM_QA_PROJECT_REF` a non-production ref; `SUPABASE_URL` exactly that project; a JWT service-role key whose decoded `ref` claim (and the anon key's, if JWT) is that project — a consistency check, not signature verification; no production-only secret (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*`, `ANTHROPIC_API_KEY`, `USDA_API_KEY`); `SITE_URL` not the production site | `database`, `logs` |
| disabled | anything else: **`VERCEL_ENV` absent, empty or unknown**, a Preview or Development deployment without a complete QA identity (e.g. one that inherited production variables), a missing, unknown or mismatched QA credential identity, a production endpoint or secret in QA, `MM_ENVIRONMENT=qa` on production | nothing: 503 before the route reads a body or a secret |

Capabilities: `payments` (checkout, portal, webhook), `ai` (AI Quick Log), `external` (USDA / Open Food
Facts), `database` (nutrition write, program guide, routine admin), `logs` (client error sink). QA can never
pay, call paid AI or reach an external API, whatever keys are set.

**`VERCEL_ENV` absent (owner correction 2026-12-17).** Absent or malformed deployment metadata is never
production: every guarded route answers 503. A QA service-role key whose project cannot be read (a
non-JWT key) is refused too, so QA uses the JWT-format key. Because a production runtime without
`VERCEL_ENV` would refuse every route, merging this change is gated on the owner's runtime check:
`docs/security/environment-identity-rollout.md`.

`qaProblems()` requires all of the following:

- exactly the eight keys;
- `environment: 'qa'`;
- an `https://<20-char-ref>.supabase.co` URL, or a local stack, that is not the production project;
- an anon key that is not production's;
- `analyticsEndpoint: null`, so funnel telemetry never leaves QA;
- `paymentsEnabled: false` and `aiEnabled: false`;
- a banner that says QA and synthetic data;
- `hosts`: the exact lower-case QA host name(s) the overlay is for, never a production host.

**Visible marker.** On a QA (or disabled) page, `showBanner` pins a red uppercase strip to the top. On
production it renders nothing.

**Why this does not depend only on failing tests.** Tests still fail if a production default changes, if
an overlay is committed, or if a page loads the module unreviewed. The resolver adds structural
protection on top of that:

- production hosts cannot select QA;
- no other host can reach production, with or without an overlay;
- a route on a preview that inherited production variables refuses to run;
- the preflight (§3) refuses a QA environment whose server variables point at production.

## 2. What a QA build adds (Owner, at QA creation; nothing is done now)

1. **`app-config.qa.json`** (data only), supplied to the QA build and never committed:

   ```json
   { "environment": "qa", "supabaseUrl": "https://<qa-ref>.supabase.co", "supabaseAnonKey": "<qa publishable key>",
     "analyticsEndpoint": null, "paymentsEnabled": false, "aiEnabled": false,
     "banner": "QA PREVIEW · synthetic data only", "hosts": ["<qa host>"] }
   ```

   and **`app-config.qa.js`**, generated from it and never hand-written:
   `node scripts/qa-preflight.js --emit-overlay --overlay-json app-config.qa.json > app-config.qa.js`.
   The preflight accepts only that exact wrapper, byte for byte, and never executes it.

2. **Script tag.** On the QA branch only, add `<script src="app-config.qa.js"></script>` before the
   `app-config.js` tag that every page already carries. A mechanical, reviewable tag addition; no value
   changes. On `main` no page references an overlay (pinned by test).
3. **The reviewed QA hostname**, added to `QA_HOSTS`. It is a `*.vercel.app` host of a separate QA
   project, never a production host.
4. **The CSP, scoped to the QA host only.** Add a host-conditioned header rule in `vercel.json`, so
   production's CSP is not widened. This is a deployment-config change and needs approval:

   ```json
   { "source": "/(.*)", "has": [{ "type": "host", "value": "<qa host>" }],
     "headers": [{ "key": "Content-Security-Policy", "value": "<production CSP with connect-src → the QA Supabase host>" }] }
   ```

5. **The two adaptive flags**, set to `true` on the QA branch only. Four tests pin them to `false`, so
   that branch can never pass `verify` into `main`.

**Service-worker and cache isolation.** Caches, the service worker, `localStorage`, `sessionStorage`
and IndexedDB are all per origin. A QA host is a different origin, so it can never read or poison
production's caches or sessions. The SW policy files need no change. The preflight requires the QA host
to differ from every production host.

## 3. Preflight (executable): `scripts/qa-preflight.js`

The script is read-only and offline. It prints only variable names and verdicts, never a value. It exits
0 only when every check passes.

```
node scripts/qa-preflight.js --env-file <QA Preview-scope export> --overlay-json app-config.qa.json \
  --overlay-script app-config.qa.js --host <qa host>
```

| Group | Check |
|---|---|
| Env file | strict `KEY=VALUE` parsing: a duplicate key, a malformed line or an unbalanced quote is a failure, never skipped |
| Identity | `MM_ENVIRONMENT=qa`; `MM_QA_PROJECT_REF` names the QA project; `VERCEL_ENV` is not set by hand; `api/_environment.js` resolves the variables to `qa` on a Preview deployment and refuses them on a production one; `SITE_URL` is not the production site |
| Database | `SUPABASE_URL` is a Supabase project and not production; the anon key is not production's; the service-role key's `ref` is readable, is not production, and equals `MM_QA_PROJECT_REF` and the URL's project |
| Secrets / payments | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and every `STRIPE_PRICE_*` are absent; a publishable key, if any, is `pk_test_`; no variable holds a live Stripe value |
| Paid / external APIs | `ANTHROPIC_API_KEY` and `USDA_API_KEY` are absent; `AI_FOOD_DAILY_LIMIT=0`, so the AI route fails closed before any model call |
| Accounts | `ROUTINE_ADMIN_USER_IDS` lists only ids in `scripts/qa-fixture-accounts.json` (owner-approved QA fixtures; empty today). A synthetic-looking UUID is never accepted as proof |
| Client | the overlay is strict JSON (no duplicate keys, nothing after the value); the script is exactly the generated wrapper; it resolves to QA on the exact QA host; it names the same project as the server; production hosts ignore it |
| Repository | the shared CSP names only the production Supabase host; no overlay is committed; every page that loads `supabase.js` loads `app-config.js` first; `QA_HOSTS` lists only reviewed `*.vercel.app` hosts |

The list of variables the API routes read is re-derived from `api/*.js` by `app-config.test.js`, so a new
variable cannot be missed.

**Manual steps that remain** (a tester, before every session):

- the banner is visible;
- the address bar shows the QA host;
- the network panel shows requests only to the QA Supabase host;
- signed in as a synthetic account.

## 4. Synthetic users and entitlements (Owner, in the QA project only)

- **Accounts.** Emails on a reserved domain (`@example.invalid`), created by the QA project's admin API or
  SQL; no real email address is ever used. Their ids are recorded in `scripts/qa-fixture-accounts.json`
  in a reviewed change; only those ids may be QA admins.
- **Entitlements.** Write `purchases` rows directly, with the same shape the access policy reads:
  - `status` `active` or `past_due`;
  - `product` = the Program slug, or `ai_membership` plus an `included_with_membership` published
    Program.

  No Stripe object is involved. Cover four personas: free, trial (status `active` from a mapped
  `trialing`), member, and single-Program buyer.
- **Catalog and Programs.** Replay the repository migrations into the QA project in order. Do not copy
  production data.

## 5. Cleanup and rollback

- **End of a session.** Run the QA project's reset script: delete the synthetic users, which cascades to
  their rows. The synthetic catalog stays.
- **Withdrawing QA entirely.** Delete the QA Vercel project and the QA Supabase project, remove the QA
  host from `QA_HOSTS`, and remove the host-scoped CSP rule. No production state is ever touched, so
  rolling back QA has no production step.
- **If the preflight ever fails after a session started:** stop, discard the session's results, and fix
  the environment before any rerun.

## 6. Assessment: previews and branch protection (read-only, 2026-12-17)

**Vercel previews today.**

- `vercel.json` has no `git.deploymentEnabled` setting, so the Vercel GitHub integration builds a
  preview for every pushed branch.
- Every preview's client talks to the **production** database, with real accounts, because the values
  are hard-coded. Only the flags-OFF defaults keep adaptive behaviour inert.
- The Preview-scope server variables cannot be seen from this session. If they hold production values,
  a preview's API routes act on production with the service role.
- **Owner decisions:**
  1. confirm the Preview scope;
  2. consider Vercel deployment protection for previews (a dashboard setting);
  3. create the QA host as a separate project, so its environment can never inherit production's.

**Branch protection.** `main` is protected by the active repository ruleset "Protect main", which has no
bypass actors. Its rules:

- deletion blocked;
- non-fast-forward (force push) blocked;
- the `verify` check required.

There is **no pull-request rule**, and `strict_required_status_checks_policy` is **false**, so branches
need not be up to date. AGENTS.md §9 records both as configured. Changing protection is outside this
assignment and is an owner decision.
