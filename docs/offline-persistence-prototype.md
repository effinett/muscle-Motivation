# Offline workout persistence — synthetic prototype and findings (roadmap §10.19 / QA-12, WP7, 2026-12-17)

> **2026-12-31:** Stage 1 (unsent set changes survive a closed app) reuses this prototype's storage, now in
> `device-store.js`, through `set-recovery.js`. The operation protocol below stays unwired: it needs the §5 schema and is
> Stage 2 (roadmap §10.19).

> **Status: SYNTHETIC PROTOTYPE.** `workout-outbox.js` is loaded by no page, the service worker and its
> policy are unchanged, and no schema, RPC or migration was created. The prototype proves the protocol
> that #180 (`docs/offline-workout-architecture-audit.md`) proposes, against injected storage and a fake
> server. It sets no product, security, caching or schema decision. Every production step in §6 needs its
> own approval.

## 1. What was built

- **`workout-outbox.js`.** Covers #180's narrow scope: start online, then resume, edit and finish
  offline. It provides:
  - a **store contract**, `tx(mode, fn)` with `get/put/del/list`, with all-or-nothing transactions;
  - `memoryStore()`, which follows IndexedDB's transaction rules and supports failure injection;
  - `idbStore()`, the IndexedDB adapter;
  - `createOutbox()`;
  - `fakeRemote()`, a server that dedupes by operation id, keeps a revision and the last writer, and
    runs completion side effects once.
- **`workout-outbox.test.js`** (21 tests). Covers every behaviour below, on the memory store.
- **`benchmarks/offline-idb-browser.js`** (6 checks). Runs the IndexedDB adapter in **real headless
  Chromium 158**, served on loopback. It covers:
  - rollback of a thrown transaction;
  - snapshot, prescription and outbox surviving a reload;
  - a lost response acknowledged on retry;
  - two tabs appending distinct, ordered seqs;
  - a live lease respected across tabs;
  - a late success from a run that lost its lease changing nothing (round 4 fencing).

  It is not in `npm test`, because it needs a browser.

## 2. Capabilities proven

| Requirement | How | Test |
|---|---|---|
| Local persistence interface | injected store contract; memory and IndexedDB adapters | all; browser 1–2 |
| Session identity | snapshot key `(account, workoutId)`; the server id from the online Start | resume, isolation |
| Operation ids | client `opId` per change, kept across retries | lost response |
| Ordered operations | per-workout `seq` inside the same transaction; replay in `seq` order; stop at the first failure | ordered replay; browser 4 |
| Idempotent replay | server dedupes by `opId`; a duplicate counts as an ack | lost response, failure before commit |
| Retry | network or server failure keeps the entry; attempts are counted | ordered replay |
| Acks | an entry is removed only with the server's ack, in one transaction with the confirmed revision | ordered replay |
| Interrupted-write recovery | snapshot change and outbox entry commit together or not at all (abort, quota) | interrupted write; browser 1 |
| Duplicate prevention | client `setId`, so a double tap is one row; completion side effects once per workout | duplicate prevention |
| Reconnect sync | `sync()` on foreground or reconnect; background sync is not required | ordered replay |
| Cross-device conflicts | each send carries the confirmed `baseRevision`; a newer remote change by another device, or a finish elsewhere, gives `needs_attention`; local work is kept; nothing overwrites; the person chooses rebase or keep-remote | conflict, finished elsewhere |
| Prescription and set-target preservation | no operation may carry `prescription` or `target_sets`; swap keeps `target_sets`; remove takes its sets with it, on both sides | prescription test |
| Timer continuity | rest end stored as wall-clock time in the snapshot; survives reload; capped at 15 min, the `rest-timer.js` expiry, if the clock moves back | timer test |
| Logout | refused while work is unsent; an explicit discard removes only this account's keys | sign-out |
| Account isolation | other accounts' keys are never read; a record naming another account is refused; the server refuses a non-owner (RLS) | isolation, ownership |
| Cleanup | removed only when finished, fully synced and not in conflict | cleanup |
| Schema versions | a snapshot from a newer app version is refused and left intact | schema test |
| Multi-tab | one store queue gives distinct seqs; a fenced store lease gives one sync run at a time (§3a); dedupe covers a lost lease | two tabs, lease expiry, the 12 `fencing:` tests; browser 4–6 |

## 3. Guarantees, and what is NOT guaranteed

**Guaranteed by the protocol, given a correct server side:**

- "Saved on this device" is shown only after the local transaction committed.
- An acknowledged operation is applied on the server once.
- Unacknowledged work is never deleted except by an explicit discard.
- A newer remote change is never overwritten silently.
- The Start prescription and every `target_sets` survive any local edit and replay.

**Not guaranteed. These are honest limits:**

- **Eviction.** The browser may clear site data under storage pressure, or after inactivity on iOS
  Safari. Unsynced work is then lost (the eviction test). `navigator.storage.persist()` returned
  `false` in headless Chromium. It is a request, never a promise. Devices need physical validation.
- **Background execution.** Sync runs in the foreground and on reconnect only. Background Sync is
  unsupported on iOS, and it is an optimisation, never a dependency.
- **Clocks.** The rest timer uses the wall clock, since no monotonic clock survives a reload. Conflicts
  use server revisions, never device clocks.
- **App updates.** A newer snapshot schema blocks an older shell (refuse, keep data). A migration path
  for older-to-newer snapshots is still to be written with the shell versioning work.
- **Offline auth.** The prototype trusts the signed-in account it is given. Offline expiry, remote
  revocation and shared devices remain #180's product and security decision.
- **The real server.** `fakeRemote()` models the required behaviour. Today's database has **no**
  operation-id storage or dedupe (see §5). `workout.html` generates no client ids.

## 3a. Lease fencing (owner round 4 WP6)

The round-3 lease gave one sync at a time only while every request finished within the lease. A run
whose lease expired mid-request could still, when its late response arrived, delete an entry, rewrite
`confirmedRevision`, flag a conflict or delete the next holder's lease. Fixed in `workout-outbox.js`:

- **Unique run ownership.** Every `sync()` call takes the lease as a new run (`newId()`), so two calls
  in one tab are distinct holders and one of them is `busy`. The label argument is diagnostic only.
- **Fencing epoch.** Each takeover writes epoch = last epoch + 1. Release clears the holder and keeps
  the epoch (the record is not deleted), so epochs only rise.
- **Renewal.** The lease is renewed before every send. A run that cannot renew stops (`lease_lost`).
- **Fenced writes.** Every write after a round-trip — ack, conflict flag, attempt count — first checks,
  in the same transaction, that the run still holds the lease (same id and epoch), that the entry
  still exists, and that it has the same `opId`. Otherwise the response is discarded. Release is
  fenced the same way, so a stale run never releases another run's lease.
- **Strict ack matching.** An acknowledgement must name the `opId` sent and carry a numeric
  revision; otherwise the entry is kept (`retry`).
- **Monotonic revision.** `confirmedRevision = max(stored, acked)`.
- **Clocks.** Time is used only for expiry (liveness), never for safety. A lease more than `LEASE_MS`
  ahead can only come from a clock moved back, so it is treated as expired. A clock moved forward can
  at worst cause an early takeover, which fencing makes harmless. The server's `opId` dedupe makes
  the next holder's resend of an in-flight entry a duplicate, never a second apply.

Tested (memory store, `workout-outbox.test.js`, 12 `fencing:` tests):

- late success, late conflict and late network failure from a run that lost its lease;
- same-tab concurrency;
- epochs across release, crash and takeover;
- renewal keeping a healthy long run;
- clock moved back and forward;
- strict ack mismatch and missing revision;
- duplicate acks;
- sign-out with discard and eviction mid-request;
- account switch mid-request;
- retry after a crashed lease holder (completion effects exactly once).

The core scenario also runs in real Chromium IndexedDB (browser check 6).

Not covered: two *devices* need no lease (server revisions decide, §3). The Web Locks API remains a
recommended addition, not a substitute (§4).

## 4. IndexedDB versus localStorage

- **localStorage** is synchronous, string-only, capped at about 5 MB, and has no transactions. A
  snapshot and its outbox entry cannot be written atomically, and two tabs can interleave a
  read-modify-write. It also blocks the main thread. It stays fine for what it holds today: a rest
  timestamp and session keys.
- **IndexedDB** has atomic multi-key transactions, which the prototype relies on. It also offers
  structured values, larger quotas and cross-tab visibility, and it is available in workers.
- **Caveats observed and designed for:**
  - a transaction auto-commits when it awaits anything but its own requests, so `fn` may await only
    store calls;
  - private modes and quotas can throw (`QuotaExceededError`), which is surfaced, with nothing changed;
  - eviction is still possible;
  - Safari historically had IndexedDB bugs, so physical-device validation is required.
- **Recommendation.** Use IndexedDB for the snapshot and outbox. Keep localStorage for the existing
  small keys. Use the Web Locks API, where available, in addition to the store lease, which remains
  the fallback.

## 5. Schema proposal (NOT a migration; for review)

Idempotent replay needs the server to remember operation ids, and adding a set needs a client-chosen id.
Proposed shape, to be written as a guarded pending migration only after approval:

```sql
-- 1. Client ids for rows created offline (a double tap or a replay is one row).
ALTER TABLE public.workout_sets ADD COLUMN client_id uuid;
CREATE UNIQUE INDEX workout_sets_client_id_key ON public.workout_sets (workout_exercise_id, client_id);  -- plain, PostgREST-safe
-- 2. The dedupe ledger: one row per applied operation, owner-only.
CREATE TABLE public.workout_ops (
  op_id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workout_id uuid NOT NULL REFERENCES public.workouts(id) ON DELETE CASCADE,
  seq int NOT NULL, type text NOT NULL, applied_revision int NOT NULL, applied_at timestamptz NOT NULL DEFAULT now());
-- 3. A revision on the workout for conflict detection.
ALTER TABLE public.workouts ADD COLUMN revision int NOT NULL DEFAULT 1;
-- 4. One SECURITY INVOKER RPC, apply_workout_op(op jsonb), so RLS applies. In one transaction it:
--    checks auth.uid() owns the workout; returns the stored result if op_id exists (duplicate);
--    compares base_revision (conflict); applies the change; bumps revision; inserts the ledger row.
--    workout.finish runs PR detection and Program advance there, keyed by workout id, exactly once.
```

Interactions with the work in review:

- `workouts.prescription` (p6_1) stays write-once at Start, which is online.
- The ledger never stores set values twice.
- Recovery must refuse while ledger rows exist.

## 6. Production sequence (each step needs its own approval)

1. #203 merges, then TX-2 (Design System 2.0, GPT Work) settles the workout controls. The roadmap order
   is unchanged: Training Experience Redesign → offline workout reliability → 4.5-I.
2. Owner decisions on #180's open items:
   - offline auth, expiry and revocation;
   - the shared-device and sign-out policy;
   - retention.
3. Shell work (#180), which needs service-worker policy approval:
   - the dependency inventory;
   - bundling or self-hosting Supabase UMD and Lucide;
   - guarding `lucide.createIcons()`;
   - atomic versioned install.
4. The §5 schema as a guarded pending migration, proven on disposable PostgreSQL. Then approval and
   application.
5. Wire `workout-outbox.js` into `workout.html` behind an OFF flag:
   - `updateSet`, `toggleSet`, `addSet`, swap, remove and finish go through `apply()`;
   - the UI shows saved-on-device, syncing, synced and needs-attention states;
   - the session builder runs `sync()` before building the next session, so ramp exposure counts only
     confirmed sets.
6. Integrated QA in the isolated QA environment (#218), then physical iOS and Android installed-PWA
   validation:
   - airplane mode at every write boundary;
   - force close;
   - upgrade with pending work;
   - eviction behaviour.

   Record OS and browser versions.
7. Activation through 4.5-I's flags-on certification only.
