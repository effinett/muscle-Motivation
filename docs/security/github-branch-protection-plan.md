# `main` protection — current state and recommended ruleset (owner round 4 WP2, 2026-12-17)

**Status: APPLIED BY THE OWNER (read back 2026-12-18).** The live ruleset now includes the `pull_request`
rule (0 approvals) and `strict` required checks. See `docs/ROADMAP-HISTORY.md` → 2026-12-18. Claude
changed no ruleset; the text below is the 2026-12-17 proposal, kept as history.

## 1. What is live today (read back 2026-12-17)

Repository ruleset **"Protect main"** (id `20273941`, created 2026-08-03, enforcement `active`, target
`~DEFAULT_BRANCH`, **no bypass actors**, `current_user_can_bypass: never`):

| Rule | Live | Effect |
|---|---|---|
| `deletion` | yes | `main` cannot be deleted |
| `non_fast_forward` | yes | no force-push to `main` |
| `required_status_checks` | yes, `verify` (integration 15368, GitHub Actions) | the new `main` head must carry a passing `verify` |
| `strict_required_status_checks_policy` | **false** | a PR may merge **without** being up to date with `main` |
| `pull_request` | **absent** | a PR is **not** required |

Classic branch protection: none (`GET …/branches/main/protection` → 404). The ruleset is the only control.

**Consequences, stated plainly:**

1. **A PR is not required.** A direct push to `main` is refused only when the pushed commit has no
   passing `verify`. A commit that already passed `verify` elsewhere, for example through
   `workflow_dispatch` on a branch (which this repo uses for stacked PRs), can be pushed to `main` directly.
2. **The merged result is not verified before merge.** With `strict=false`, `verify` proves the PR
   head, not the PR head merged with the current `main`. The push-to-`main` CI run catches a semantic
   conflict only after it has landed.
3. **AGENTS.md §9, roadmap §2.2/§10.7 and the 2026-08-14 history entry described a required PR and an
   up-to-date requirement.** The live ruleset has neither. Those documents are corrected in this change
   to separate *current* from *proposed* (history is append-only: a correction entry is appended).

## 2. Three different things — do not conflate them

| Control | What it proves | Where it lives |
|---|---|---|
| **CI verification** | the exact commit passes `npm run verify` (tests, nutrition eval, strict benchmarks) | required status check `verify` |
| **Independent review** | a second agent (Codex / ChatGPT) or person read a specific head and reported findings | PR comment or review naming the **head SHA** it reviewed |
| **Human approval** | the owner decided this ships | the owner's merge action itself |

A green `verify` is not a review, and a review is not approval. A review applies only to the head it
names. A push after the review means the newer commits are unreviewed until reviewed again.

## 3. Recommended ruleset

Exact body: [`proposed-main-ruleset.json`](proposed-main-ruleset.json). Diff against the live ruleset:

```diff
   "bypass_actors": [],
   "rules": [
     { "type": "deletion" },
     { "type": "non_fast_forward" },
+    { "type": "pull_request",
+      "parameters": {
+        "required_approving_review_count": 0,
+        "dismiss_stale_reviews_on_push": true,
+        "require_code_owner_review": false,
+        "require_last_push_approval": false,
+        "required_review_thread_resolution": false,
+        "allowed_merge_methods": ["merge", "squash", "rebase"] } },
     { "type": "required_status_checks",
       "parameters": {
-        "strict_required_status_checks_policy": false,
+        "strict_required_status_checks_policy": true,
         "do_not_enforce_on_create": false,
         "required_status_checks": [{ "context": "verify", "integration_id": 15368 }] } }
   ]
```

Why each value:

- **`pull_request` with `required_approving_review_count: 0`.** Every change lands through a PR, but
  no approval count. GitHub never lets a PR author approve their own PR, and the PRs in this repo are
  opened under the owner's account, so any count of 1 or more would lock the single owner out of every
  merge. Human approval stays the merge act (§2).
- **`dismiss_stale_reviews_on_push: true`.** Any review that *is* given is tied to the head it was given
  on, and a new push dismisses it.
- **`required_review_thread_resolution: false`.** Optional. Setting it `true` makes every open review
  thread (including a second agent's inline comments) block the merge until resolved. That is stronger,
  but a single owner must then resolve every bot thread by hand. Recommended `false` now; revisit when a
  second human reviews.
- **`strict_required_status_checks_policy: true`.** A PR must be up to date with `main`, so `verify` runs
  on what will actually land. Cost: every merge to `main` makes the other open PRs "out of date" until
  they merge `main` (one click, "Update branch").
- **`allowed_merge_methods`.** All three, as today (history uses merge commits). Narrowing this is a
  separate preference, not a security control.
- **`bypass_actors: []`.** Kept, so nobody, the owner included, merges red or unreviewed by default. If
  CI itself breaks, the escape hatch is to edit the ruleset temporarily, which is an audited action. If
  the owner prefers a standing escape hatch, add the repository-admin role with `bypass_mode: "pull_request"`
  (bypass only through a PR, which stays visible). That trades the strict no-bypass stance for
  convenience, so it is the owner's call.

### Apply — GitHub UI

1. Repository → **Settings → Rules → Rulesets → "Protect main"**.
2. Leave *Enforcement status: Active*, *Bypass list: empty*, *Target: Default branch*.
3. Tick **Require a pull request before merging**:
   - *Required approvals*: **0**;
   - tick *Dismiss stale pull request approvals when new commits are pushed*;
   - leave the other options unticked;
   - *Allowed merge methods*: all.
4. Under **Require status checks to pass**, tick **Require branches to be up to date before merging**.
   Keep `verify` (GitHub Actions) as the only required check.
5. Keep **Restrict deletions** and **Block force pushes** ticked. **Save changes.**

### Apply — API (equivalent)

```sh
gh api -X PUT repos/effinett/muscle-Motivation/rulesets/20273941 --input docs/security/proposed-main-ruleset.json
gh api repos/effinett/muscle-Motivation/rulesets/20273941   # read back and compare with §3
```

### Verify after applying

- Pushing a branch commit directly to `main` → refused ("Changes must be made through a pull request").
- A PR behind `main` shows "This branch is out-of-date with the base branch"; merge stays blocked until it is updated.
- A PR with red `verify` → merge blocked. A PR with green `verify` and up to date → merge allowed for the owner, with 0 approvals.
- `git push --force` to `main`, and deleting `main`, are still refused.

## 4. Stacked PRs and workflow triggers

`ci.yml` runs on `pull_request` to `main`, `push` to `main` and `workflow_dispatch`. Consequences:

- **A PR whose base is another branch gets no `verify` at all.** Today the agents dispatch CI by hand
  (`actions/workflows/ci.yml/dispatches` with `ref=<branch>`). That run is attached to the head commit,
  not to the PR.
- **Retargeting a stacked PR to `main` does not start CI.** The default `pull_request` types are
  `opened`, `synchronize` and `reopened`; a base change is `edited`. The PR then shows a `verify`
  status only if a dispatched run exists for that exact head. With `strict=true`, merging `main` into
  the branch (needed anyway) pushes a new head, and that starts CI.
- **Rule for stacked work under the new ruleset:**
  1. merge the bottom PR;
  2. retarget the next PR to `main`;
  3. update it from `main` (push);
  4. wait for `verify` on that new head;
  5. review that head;
  6. merge.

  Never merge a stacked PR into its parent branch as a way round review.
- **Optional workflow improvement (proposal, not applied).** Add `types: [opened, synchronize, reopened,
  edited]` to the `pull_request` trigger, with a job condition
  `if: github.event.action != 'edited' || github.event.changes.base`. A retarget then starts CI by
  itself, and title or body edits still do not. This is a CI change for its own PR.

## 5. Tying review to the exact head

The convention to use from now on, which needs no tooling:

- A review comment states `Reviewed head: <full SHA>`.
- The merge happens only when the PR head equals the reviewed SHA and `verify` is green on it.
- Any later push (including "Update branch" from `main`) needs either a new review, or the reviewer's
  explicit note that the delta is only the `main` merge. The checkpoint on #179 records reviewed heads.
