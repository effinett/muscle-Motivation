# Production compatibility probe for PR #218 — SUPERSEDED, DO NOT DEPLOY

> **Superseded 2026-12-18** after the independent review (#218 comment 7852567252) held it. These risks had no
> technical prevention:
> - a probe-only deployment could replace the live site if promoted;
> - the project's effective build and install commands would run with production variables;
> - alias, protection and cost guarantees rested on procedure.
>
> **Rejected by the owner (2026-12-20)**, and so is the report-only mode proposed in its place. The proposed
> replacement is a separate diagnostic-only release based on `main`, not part of #218:
> `docs/security/production-compatibility-diagnostic.md`. This document and `scripts/compat-probe/` are kept
> only as review history.
> Removing them is an owner decision. Nothing here was ever deployed or run.

## 1. Why

The protected Preview check passed on exact head `41328cf` (#218 comment 7851109491): `VERCEL_ENV=preview`
reaches a Preview function. Two things are still unproven, and both decide whether merging #218 would turn
every API route into a 503:

- that a **production** function receives `VERCEL_ENV=production`;
- that the sensitive, unreadable **production `SUPABASE_URL`** equals the pin, character for character.

The probe answers both, without reading or exposing a value and without receiving customer traffic.

## 2. The artifact

| File | Role |
|---|---|
| `scripts/compat-probe/probe.js` | the handler (source; never deployed from the repository) |
| `scripts/build-compat-probe.js` | assembles the deployable directory; refuses on any mismatch |
| `compat-probe.test.js` | synthetic tests (no secrets, no network) |

`scripts/` is in `.vercelignore`, so neither file is ever part of an app deployment, and the app has no probe
route (tested).

`node scripts/build-compat-probe.js --out <new dir> --expect-guard-sha256 <reviewed sha256>` writes
**exactly three files**:

- `api/_environment.js`: a byte-for-byte copy of the reviewed guard;
- `api/mm-compat-probe.js`: the handler, with that sha256 baked in;
- `vercel.json`: `no-store`, `noindex` and `nosniff` headers only.

It writes no package.json, no dependencies, no pages, no other routes, no crons, rewrites or build settings.
It refuses and writes nothing when the guard's sha256 is not the reviewed one, or when the output directory
is not empty. Then it prints each file's sha256.

**GET `/api/mm-compat-probe` returns only `PASS` or `FAIL`.** It does not say which check failed. Any other
method returns 405 `FAIL`. PASS needs all eight checks:

| Check | Passes when |
|---|---|
| `guard_identity` | the deployed `_environment.js` hashes to the baked-in reviewed sha256 (an unbuilt probe always fails) |
| `deployment_identity` | `VERCEL_ENV === "production"` at runtime |
| `endpoint_pinned` | `SUPABASE_URL` is exactly `https://igzvphmhyrdjjvzbxnuh.supabase.co`, optionally with one trailing `/`. The probe pins this itself as well as through the guard |
| `keys_present` | all 12 Production-only variables from the 2026-12-17 read-back are non-empty (presence only) |
| `key_claims` | for JWT-format Supabase keys, the **decoded** claims are `ref` = production and the right `role` (`service_role` / `anon`). For prefixed keys, the right `sb_secret_` / `sb_publishable_` prefix. Unrecognized formats fail. **Decoded, not verified:** no signature or credential check |
| `no_qa_markers` | `MM_ENVIRONMENT` is unset or `production`, and `MM_QA_PROJECT_REF` is unset |
| `guard_decision` | `serverEnvironment(process.env).name === "production"` |
| `capabilities` | production's list is exactly `ai, database, external, logs, payments`, and `allows()` is true for each |

The probe makes no `fetch`, no database call, no log and no write, reads nothing from the request but its
method, and sets no cookie. Its only modules are `./_environment.js`, `node:crypto` and `node:fs`; it uses
`fs` to read the guard's own bytes. All of this is tested by static checks on the built file.

**A PASS proves configuration compatibility with the guard only.** It does not prove that any credential
works, that Stripe, Anthropic or USDA accept their keys, or that the app functions.

## 3. Exact-URL correction (in the same proposal)

The guard on `41328cf` compares the host after URL parsing. A WHATWG URL parser normalizes many spellings to
that host, so these all resolved to `production`:

- `:443`, `:0443`;
- upper case;
- leading or trailing whitespace, `\n`, `\t`;
- `?`, `#`, `/.`, `/./`;
- `https:\\host`, `https:host`;
- `%76`-encoded hosts.

The correction adds `exactEndpoint(raw, host)`: `raw === "https://" + host` or `raw === "https://" + host + "/"`,
with no parsing. Production and QA both use it, and so does the QA preflight. Regression tests in
`app-config.test.js` cover 44 production variants, including invisible and lookalike characters. The corrected
guard's sha256 is **`8a90454c3d045bc4e03368df9c42cfcee77843ec17b2e1776cb47231c45d0af6`** (it was `67b9fc63…`).
Because the guard changes, the protected Preview check must be **repeated** on the corrected head.

## 4. Staging procedure (Owner, only after separate authorization)

**Preconditions (read-only):**

1. The corrected #218 head is reviewed. Its guard sha256 equals the value in §3. The protected Preview check
   has been repeated on that head.
2. The Vercel plan is Hobby with no paid add-on, and Deployment Protection still covers `*.vercel.app`
   deployment URLs (`all_except_custom_domains`, read back 2026-12-17).
3. Record the current production deployment id, and which deployment the production domains
   (`musclemotivation.fit`, `www.musclemotivation.fit`) point to.

**Run:**

4. On a trusted machine, check out the reviewed commit and run:
   ```
   node scripts/build-compat-probe.js --out /tmp/mm-probe --expect-guard-sha256 8a90454c…5d0af6
   ```
   Compare the three printed hashes with the reviewed ones. Inspect the directory: three files only.
5. `cd /tmp/mm-probe && vercel link` to the existing project. This writes `.vercel/` locally only. **Never run
   `vercel pull` or `vercel env`**: they would download or print values.
6. Run `vercel deploy --prod --skip-domain`. This creates a **staged** production deployment: production
   variables, `VERCEL_ENV=production`, and **no domain assigned**. Do not add `--public`.
7. Read only, before opening it, that the deployment is target `production` and READY, and that the
   production domains still point to the deployment recorded in step 3.
8. In a browser signed in to Vercel, open `https://<that deployment URL>/api/mm-compat-probe` once. Record
   `PASS` or `FAIL`.
   - Do not create a share link, a protection bypass or an alias.
   - Do not use curl with a bypass token.

**After:**

9. Re-check that the production domains still point to the step-3 deployment.
10. **Never promote the probe deployment.** If a rollback is ever needed, choose the target by its exact
    deployment id, never "previous".
11. The probe deployment stays listed and unpromoted. Removing it is a separate deletion decision.

**Reading the result:**

- **PASS:** #218's production gate is satisfied for configuration. The merge still needs review, and the
  merge-and-watch steps in `environment-identity-rollout.md` still apply.
- **FAIL:** do not merge #218. The probe does not say why, by design. The owner checks the Vercel screens
  (variable names, scopes, system-variable exposure) without printing values. Fixing a variable is a
  separate configuration authorization.

## 5. Protection and cost

| Property | How it is met | Evidence today |
|---|---|---|
| No production domain and no customer traffic | `--skip-domain`, plus checks before and after (steps 3, 7, 9) | procedure only, not yet run |
| Only the owner can reach it | Deployment Protection on `*.vercel.app` | owner read-back 2026-12-17 (`all_except_custom_domains`). Re-check in step 2 |
| No value exposed | body is `PASS` / `FAIL` only; no logs | tests on the built file |
| No external call or database request | modules limited to the guard, `crypto` and `fs`; static checks | tests |
| Exact reviewed guard | baked-in sha256, checked at build time and again at runtime | tests (a tampered or unbuilt guard fails) |
| No spending | one Hobby deployment and one or a few invocations; no paid features (no Rolling Releases, custom environments or protection bypass) | the plan must be confirmed by the owner in step 2; Claude cannot read billing |

## 6. Remaining risks

- **Promotion is not technically locked.** Vercel offers no per-deployment promotion lock on this plan that
  this review can verify. If someone promoted the probe, the site would serve only the probe, and every page
  would 404 until an Instant Rollback to the step-3 deployment id. Mitigation: steps 3, 7, 9, 10 and 11, and
  the deployment's obvious three-file content.
- Whether the Instant Rollback candidate list can include a never-promoted staged deployment is **unverified**.
  Hence step 10: always choose by id.
- Project build settings apply to CLI deployments. A custom build or install command could make the probe's
  build fail. That is a safe failure (nothing READY), but it means no result.
- The probe proves configuration only (§2). Credential validity and app behavior are proven only by the
  merge-and-watch step.
- The probe reads production variables at runtime inside a protected deployment. If protection were off, a
  visitor would still see only `PASS` or `FAIL`.
