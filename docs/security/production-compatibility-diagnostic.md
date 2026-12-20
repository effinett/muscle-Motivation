# Production compatibility diagnostic for #218 (DIAGNOSTIC ONLY, NOT ENFORCEMENT)

> **Status 2026-12-20: completed and being removed.** Pushed as draft PR #222 (`783c757`), merged by ChatGPT after
> exact-head verification (`main` `af049ead27774947b008d455c202fa5e656effd5`), deployed by the ordinary Git path as
> `dpl_Ew6XLJhdXJq1wJVrgjstV7JxVUn4`. Production read: `WOULD_PASS`, `vercel_env=production`, `guard_reviewed=match`,
> all eight checks passed, missing `none`. The #218 release candidate removes `api/_compat-diagnostic.js`, its
> `usda-search` hook and `compat-diagnostic.test.js`, keeps the guard byte-identical, and keeps a test that fails if
> any of them returns. The evidence and its limits are recorded in `docs/security/environment-identity-rollout.md`.
> The text below is the design as reviewed, kept for the record.

**Original status (before PR #222): proposal.** On 2026-12-20 the owner rejected the staged production probe,
because accidental promotion cannot be prevented, and asked for the report-only mode to be revised. #218 keeps its
fail-closed guard **unchanged**:
- exact URL validation;
- 503 for missing, malformed or unknown deployment identity;
- guard sha256 `8a90454c3d045bc4e03368df9c42cfcee77843ec17b2e1776cb47231c45d0af6`, the head the corrected-head
  Preview passed on (`7537bcb`).

This document proposes the evidence step instead. It is a **separate diagnostic-only release based on `main`**,
needing its own review and its own production authorization.

## 1. What it is

Branch `diag/production-compat-diagnostic`, commit `783c757`, on `main` `dca2d79` (later PR #222). Three changes:

| File | Change |
|---|---|
| `api/_environment.js` | **Byte-identical copy** of #218's reviewed guard (sha256 `8a90454c…`). **No route requires it.** It is consulted by the diagnostic, never obeyed |
| `api/_compat-diagnostic.js` | The diagnostic (sha256 `a4226b76…`) |
| `api/usda-search.js` | One line at the top of the handler: `try { require('./_compat-diagnostic.js').reportOnce(process.env); } catch (e) {}` |

Plus `compat-diagnostic.test.js`.

## 2. What it does

Once per function instance, on the first food search, it writes **one** runtime-log line, which only the owner reads:

```
compat-diagnostic: DIAGNOSTIC ONLY, NOT ENFORCEMENT verdict=WOULD_PASS|WOULD_FAIL vercel_env=<production|preview|development|absent|unknown>
  commit=<40-hex VERCEL_GIT_COMMIT_SHA or absent> diagnostic_sha256=<64-hex> guard_sha256=<64-hex> guard_reviewed=match|mismatch
  checks=guard_identity:…,deployment_identity:…,endpoint_pinned:…,keys_present:…,key_claims:…,no_qa_markers:…,guard_decision:…,capabilities:…
  missing=<variable names or none>
```

**The checks.** Each is pass/fail only.

| Check | Passes when |
|---|---|
| `guard_identity` | The deployed guard copy hashes to the reviewed `8a90454c…` |
| `deployment_identity` | `VERCEL_ENV` is exactly `production` |
| `endpoint_pinned` | `SUPABASE_URL` is exactly the pinned endpoint (one trailing `/` allowed), by the guard's own `exactEndpoint` |
| `keys_present` | The 12 Production-only variables are present |
| `key_claims` | JWT keys' **decoded** (unverified) `ref` and `role` match production, or the keys use the `sb_` prefixed forms |
| `no_qa_markers` | `MM_ENVIRONMENT` is unset or `production`, and `MM_QA_PROJECT_REF` is unset |
| `guard_decision` | The reviewed guard **would** decide `production` |
| `capabilities` | It **would** allow all five capabilities |

**What each requirement means here:**

| Requirement | How it is met |
|---|---|
| Non-sensitive verdicts only | The line holds fixed words, names, pass/fail, the commit id and two hashes. It is tested with synthetic secrets, a non-production ref, `:443` and upper-case hosts, none of which appears in the line |
| Bound to exact commit and guard hashes | `commit`, `diagnostic_sha256` and `guard_sha256` are on the line, and `guard_identity` fails on any other guard |
| No additional network or database calls | Its only modules are `node:crypto`, `node:fs`, `node:path` and the guard copy, which requires nothing. It reads no request and touches no response (static tests) |
| No change to access decisions | No route calls `allowRoute`: a test fails if any route references the guard. The hook is wrapped in `try/catch`, and `reportOnce` never throws and returns nothing. A test makes the diagnostic throw and checks that the route's response is identical |
| Not a permanent fail-open mode in #218 | #218 is not changed: it has no report mode. A new test on #218 **fails while `api/_compat-diagnostic.js` or its hook exists**, so enforcement can only merge after the diagnostic is removed |
| Never mistaken for enforcement | Every line starts `DIAGNOSTIC ONLY, NOT ENFORCEMENT`, and the verdict is `WOULD_PASS` or `WOULD_FAIL`, never "pass", "enforced" or "secure" |

A `WOULD_PASS` proves configuration compatibility with the reviewed guard, nothing more. It does not prove that a
credential works. Decoded claims are not cryptographic verification.

**Promotion and build.** The diagnostic release is the real app as on `main` today, plus a log line, so promoting any of
its builds is harmless. It uses the project's existing Git build path, with no new install step or dependency.
Aliases and protection are those of an ordinary `main` deploy. Cost: one ordinary deploy.

## 3. Sequence — each step a separate owner decision

1. Independent review of the diagnostic branch, then authorization to push it and open its own draft PR.
2. Its exact-head CI, and a protected Preview. There the line must read `vercel_env=preview` and `WOULD_FAIL`
   (`deployment_identity:fail`), while the routes behave exactly as on `main`.
3. Owner read-back, recorded before any production step:
   - the effective Build Command, Install Command and Output Directory;
   - Deployment Protection;
   - plan usage.
4. **Production authorization:** merge the diagnostic PR, so Vercel deploys `main`.
5. The owner searches a food once, then reads the production runtime log within its retention window.
   - Proceed only on `WOULD_PASS` with:
     - `vercel_env=production`;
     - `commit` equal to the merge commit;
     - `guard_reviewed=match`.
   - `WOULD_FAIL`: production keeps working unchanged. Fix the configuration (names only in the line), redeploy,
     and re-read.
6. Refresh #218 on the new `main` (a merge of `main`, no force-push). Remove the diagnostic file and its hook, which the #218 coexistence test forces,
   keeping the guard byte-identical. Then a fresh protected Preview check, independent review and the #218 merge
   approval.

## 4. Remaining risks

- The diagnostic itself reaches production as an ordinary release. Its change is a log line in one route; the
  behaviour is otherwise identical to `main`, which the tests check.
- Hobby log retention is short, so step 5 must follow the deploy promptly.
- The evidence is only as current as the deployment it came from. A configuration change after step 5 needs a new
  read.
