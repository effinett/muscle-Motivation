# Offline workout reliability — dependency and roadmap assessment (WP9, 2026-12-17)

> **Status: PLANNING ONLY.** This changes no code, service-worker policy, schema or roadmap order. It
> reads #180 (`docs/offline-workout-audit` @ `2fccf364`, docs only, still open) against the Phase 6
> work. #180 was written on `1f3e193` and is now behind main. Its branch belongs to its author, so
> nothing was pushed to it. Governing scope: roadmap §10.19 (QA-12).

## 1. What Phase 6 adds to the offline problem

| Phase 6 change | Offline consequence | What #180's design needs |
|---|---|---|
| #203 writes the Start prescription to `workouts.prescription` before the exercise rows are inserted, behind the flag. | Start stays online: #180 already limits offline to resuming a workout that was started online. | Add the prescription snapshot to the local active-workout snapshot. A locally finished workout's ramp exposure counts only after sync, because `ramp-exposure.js` reads server rows. That is conservative, and correct. |
| #203: ramp exposure needs completed sets compared with the recorded prescription. | Sets that have not synced yet do not count. | Replay the outbox before the next session is built. If sync is pending, the ramp shows the last confirmed stage. |
| #213: progression judges the last session by each row's saved `target_sets`. | A local edit must never change `target_sets`. | The outbox carries set values, never the prescription. A swap's update keeps `target_sets`, and so does its replay. |
| Swap updates a `workout_exercises` row in place. Remove deletes it. | Offline swap or remove means ordered update and delete operations. | Apply them in dependency order, with a stable operation id. Removing a row with queued set edits needs a defined conflict rule. |
| `session-loader.js` needs variants, entitlement, profile equipment and the catalog. | Building a session offline is unsafe: entitlement and catalog may be stale. | #180 already excludes offline starts. Keep that exclusion. |
| Rest timer: `rest-timer.js`, 15-minute localStorage expiry. | Unchanged. | Tie the timer to the snapshot, as #180 says. |

**Existing repository fact.** `workout.html` creates no client-side ids: there is no `randomUUID`, and
every row id comes from the server. #180's idempotent replay therefore needs a client operation id stored
on the server. That is a schema, RPC or migration change, and it needs its own approval.

## 2. Gates that stay where they are

- Changing the service-worker caching rules is a 4.3.2 design change, so it needs owner approval.
- The CDN dependencies (Supabase UMD and Lucide) need an approved bundling or self-hosting decision.
  `workout.html` calls `lucide.createIcons()` unguarded.
- Offline authentication, revocation and shared-device behaviour need a product and security decision.
- The workout page's controls are coordinated with TX-2, which is Design System 2.0 and out of scope here.

## 3. Recommendation

1. **Keep the roadmap order (§13):** Training Experience Redesign → offline workout reliability →
   4.5-I. Offline work changes the same workout-page write paths that #203 and TX-2 touch. Building it
   before they settle would mean building it twice.
2. **After #203 merges, and before TX-2 is implemented**, refresh #180 onto main. Its owner should do
   that, or hand the branch over. Add §1's deltas:
   - the prescription snapshot;
   - outbox replay before session building;
   - `target_sets` immutability;
   - swap and remove operation ordering.
3. **Allowed in parallel, documents and tests only:**
   - prototype the transactional store and idempotent replay against a fake database, like
     `rep-range-flow.test.js`'s FakeDB;
   - draft the operation-id schema as a pending migration file, not applied.
4. **Device evidence:** the QA preview plan's interrupted-write step
   (`docs/adaptive-programs-qa-preview-plan.md` §10, step 5) records today's known QA-12 behaviour. It is
   the baseline for the offline work.

No owner decision is needed now. The decisions in §2 come due when implementation is scheduled.
