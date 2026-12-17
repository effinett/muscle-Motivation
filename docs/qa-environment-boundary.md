# QA environment boundary and preflight (roadmap 4.5-I, owner round 3, 2026-12-17)

> **Status: repository and synthetic tests only.** No QA project, Vercel project, deployment, environment
> variable, credential, account or permission was created or changed. Every step marked **Owner** below
> needs its own approval. Production defaults are unchanged: `app-config.test.js` pins them.

This replaces the "one QA-only commit that edits the hard-coded values" step in
`docs/adaptive-programs-qa-preview-plan.md` §2. A QA build now differs from production only by
**adding** files; it edits no value in any shared file.

## 1. The boundary: `app-config.js`

One module decides which backend a page talks to. `supabase.js` and `analytics-core.js` read it when a
page loads it. A page that does not load it keeps today's literals, and no page loads it today.

The rules, in order:

1. **A production host is always production.** The production hosts are `musclemotivation.fit` and
   `www.musclemotivation.fit`. A QA overlay found on a production host is ignored and logged, never
   used. A stray QA file cannot repoint production.
2. **With no overlay, every host keeps today's behaviour.** That includes local files, localhost and
   Vercel previews.
3. **With an overlay (`window.MM_QA_CONFIG`, file `app-config.qa.js`, never committed), two conditions
   must both hold:**
   - the host is on `QA_HOSTS` (empty today; adding one is a reviewed change);
   - the overlay passes `qaProblems()`.

   Otherwise the page is **BLOCKED**: no backend at all, and a red banner says nothing is connected. A
   QA build on an unexpected host stops. It never falls back to production.

`qaProblems()` requires all of the following:

- exactly the seven keys;
- `environment: 'qa'`;
- an `https://<20-char-ref>.supabase.co` URL, or a local stack, that is not the production project;
- an anon key that is not production's;
- `analyticsEndpoint: null`, so funnel telemetry never leaves QA;
- `paymentsEnabled: false` and `aiEnabled: false`;
- a banner that says QA and synthetic data.

**Visible marker.** On a QA (or blocked) page, `showBanner` pins a red uppercase strip to the top. On
production it renders nothing.

**Why this does not depend only on failing tests.** Tests still fail if a production default changes, if
an overlay is committed, or if a page loads the module unreviewed. The resolver adds structural
protection on top of that:

- production hosts cannot select QA;
- a QA build cannot reach production on any other host;
- the preflight (§3) refuses a QA environment whose server variables point at production.

## 2. What a QA build adds (Owner, at QA creation; nothing is done now)

1. **`app-config.qa.js`**, supplied only to the QA build and never committed:

   ```js
   window.MM_QA_CONFIG = { environment: 'qa', supabaseUrl: 'https://<qa-ref>.supabase.co',
     supabaseAnonKey: '<qa publishable key>', analyticsEndpoint: null, paymentsEnabled: false,
     aiEnabled: false, banner: 'QA PREVIEW · synthetic data only' };
   ```

2. **Script tags.** On every page that loads `supabase.js`, add `<script src="app-config.qa.js"></script>`
   and then `<script src="app-config.js"></script>` before it. This is a mechanical, reviewable tag
   addition; no value changes.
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
node scripts/qa-preflight.js --env-file <QA Preview-scope export> --overlay app-config.qa.js --host <qa host>
```

| Group | Check |
|---|---|
| Identity | `MM_ENVIRONMENT=qa`; `SITE_URL` is not the production site |
| Database | `SUPABASE_URL` is a Supabase project and not production; the anon key is not production's; the service-role key's `ref` is not production and matches the QA URL |
| Secrets / payments | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and every `STRIPE_PRICE_*` are absent; a publishable key, if any, is `pk_test_`; no variable holds a live Stripe value |
| Paid / external APIs | `ANTHROPIC_API_KEY` and `USDA_API_KEY` are absent; `AI_FOOD_DAILY_LIMIT=0`, so the AI route fails closed before any model call |
| Accounts | `ROUTINE_ADMIN_USER_IDS` lists synthetic accounts only (`00000000-0000-4xxx-8xxx-…`) |
| Client | the overlay resolves to QA on the QA host; it names the same project as the server; production hosts ignore it |
| Repository | the shared CSP names only the production Supabase host; no overlay is committed; `QA_HOSTS` lists only reviewed `*.vercel.app` hosts |

The list of variables the API routes read is re-derived from `api/*.js` by `app-config.test.js`, so a new
variable cannot be missed.

**Manual steps that remain** (a tester, before every session):

- the banner is visible;
- the address bar shows the QA host;
- the network panel shows requests only to the QA Supabase host;
- signed in as a synthetic account.

## 4. Synthetic users and entitlements (Owner, in the QA project only)

- **Accounts.** Use ids `00000000-0000-4000-8000-0000000000NN` with emails on a reserved domain
  (`@example.invalid`). They are created by the QA project's admin API or SQL. No real email address is
  ever used.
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
