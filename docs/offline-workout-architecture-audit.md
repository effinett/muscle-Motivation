# Offline workout reliability: architecture audit (QA-12)

Status: **audit and design proposal; not approved for implementation**. Evidence is the repository at
`main` 1f3e193 and the owner-reported mobile QA in ROADMAP §10.19. No device experiment or production
write was performed for this audit. Changing the service-worker policy requires owner approval.

## Findings

1. **A closed app cannot rely on reopening offline.** `sw-policy.js` allowlists six public icons;
   `sw-runtime.js` leaves HTML, JavaScript, CDN, API and Supabase requests to the browser. Any ordinary
   browser cache is opportunistic, not an offline guarantee. `workout.html` also loads Supabase and
   Lucide from CDNs and calls `lucide.createIcons()` without a guard in multiple places. A cached HTML
   document alone is not a complete runnable shell.
2. **Startup requires online data beyond a stored session.** `requireAuth()` calls `getSession()`;
   its offline refresh/expiry behavior is not established by this audit. The page then calls
   `getProfile()`, which returns null on query failure, and routes a null profile to onboarding.
   `checkActiveWorkout()` and `loadExercisesForWorkout()` query Supabase directly. A shell cache alone
   cannot restore a workout, and an outage must not be mistaken for incomplete onboarding.
3. **Visible set edits are not proof of durability.** In `workout.html`, `updateSet` changes the
   in-memory set before awaiting an update and does not inspect its returned error; `toggleSet` also
   changes memory before its unchecked update. `addSet` requires a successful insert before adding
   locally. There is no identified durable workout mutation queue. QA's successful observation is
   valuable but does not prove that every offline operation or failed request was persisted.
4. **Completion is online.** `finishWorkout()` updates the server first and stops on an error. It then
   runs PR detection and, for progression workouts, advances the Program. A reliable offline completion
   must avoid running those side effects twice after a timeout or a retry.
5. **The timer is only part of the state.** `rest-timer.js` saves a per-workout rest timestamp in
   localStorage with a 15-minute expiry; workout start, session keys and selected length also use local
   storage. The set list and its mutations are not thereby made durable. Existing update acceptance
   can reload on `controllerchange`; a future local transaction must commit before such a reload.

## Recommended design for review

Build a deliberately narrow **resume and finish an already-started workout** capability first. Start
and prepare the session online, then allow that one session to reopen, edit sets, use the rest timer and
finish while offline. Make all other surfaces explicitly unavailable if their prerequisites are absent;
do not imply that arbitrary new Programs, purchases, history, picker searches or account changes work
offline. This scope covers QA-12's stated outcome without making a stale catalog or entitlement a new
source of truth. Expanding to offline starts requires a separate product and security decision.

**Public shell.** Inventory the exact HTML, same-origin scripts, stylesheet/assets and unavoidable
runtime dependencies for the resume route. Prefer a versioned, explicitly allowlisted set of public,
user-identical files; ensure any required CDN library is available under an approved deployment and
licensing approach, or provide a tested safe fallback. Never put Supabase responses, API responses,
tokens or user-specific HTML into Cache Storage. Cache policy changes, bundled dependencies and any
deployment changes require their existing approvals. Install a complete version atomically; if it
fails, retain the last usable version. Exercise update-now, later, multiple tabs, rollback and missing
  asset cases without deleting a version still needed by an active client. A shell rollback is separate
  from local-data rollback: require compatible snapshot/outbox schema versions and a migration strategy
  that cannot strand or corrupt pending work when an older shell opens.

**Local state.** Use one transactional, versioned IndexedDB store for a minimal active-workout snapshot
and an ordered outbox, keyed by account and stable workout ID. A set operation commits the mutation and
its outbox entry together before the UI claims it is saved. Store the identity, exercise order,
prescriptions, entered set values, timestamps and state needed to resume; avoid unrelated health or
profile history. Handle storage denial, quota and transaction failures visibly and preserve unsent work.
The browser may evict storage, including on iOS: request persistence where supported but never promise
it; validate behavior on physical devices and offer honest recovery guidance. Keep the rest timer's
current semantics and associate its lifecycle with the workout snapshot.

**Identity and privacy.** A snapshot belongs to the verified account that created it; never display it
to another account or after local sign-out. Clear private snapshots and queued mutations on an explicit
sign-out or account switch only after handling unsynced work explicitly: warn and offer to sync or
discard, with no silent deletion. A browser profile is not a secure user vault: a local account label
or client-side encryption with a key stored alongside data cannot prove identity or protect against a
person with device access. Offline authentication, expiry, server-side revocation and shared-device
behavior need a product/security decision: a disconnected device cannot learn of remote revocation.
Do not treat a stale local entitlement or profile snapshot as authorization to start new paid content.

**Sync and concurrency.** Assign stable client-generated operation IDs and retain them across retries;
server-side idempotency must be enforced, not just inferred from client memory. Replay in dependency
order under the authenticated owning account, remove an entry only after confirmed durable server
acceptance, and reconcile an uncertain response by operation ID. Existing generated database IDs,
row-level security and any server transaction or deduplication mechanism must be checked before choosing
the exact protocol; a schema change, RPC or migration needs separate approval. Define delete/edit,
concurrent-tab/device and already-completed-workout conflicts explicitly; do not blindly overwrite a
newer remote session. Keep the local copy and present a recoverable conflict when automatic resolution
is unsafe. PR detection and Program advancement need exactly-once or safely repeatable server-side
semantics tied to the completed workout; the current optimistic completed-state guard alone does not
prove all follow-on effects completed after a disconnect.

**User-visible state.** Distinguish saved on this device, syncing, synced, and needs attention. Never
say a workout is synced because an in-memory edit succeeded. A locally completed workout can show a
local recap; only show cross-device history and remote advancement as confirmed after synchronization.
Foreground and reconnect retries should be sufficient for correctness; background execution is an
optimization, not a requirement or guarantee.

## Validation and decisions before implementation

- Document the exact shell dependency graph, asset versioning, and auth-expiry/revocation threat model;
  agree the signed-out/shared-device behavior and retention policy with Effi.
- Prototype the transactional store and idempotent sync protocol in isolation, including a response
  lost after server commit, duplicate retries, two tabs/devices, conflict, sign-out, quota and eviction.
  Exercise session expiry on offline reopen, an older pending set edit arriving after completion, and
  an in-flight online request racing the outbox; neither ordering may silently overwrite newer data.
- Test online start → offline set edit/add/delete → force close → offline reopen → offline finish →
  reconnect, including rest expiry and one-time PR/progression effects. Verify the server state and
  local unsent queue, not just UI appearance. Cover interruption at every write boundary.
- Test fresh install, airplane-mode launch, upgrade, waiting worker, failed cache install and recovery
  on real iOS and Android installed PWAs. Record browser/OS versions and eviction limitations; current
  mobile QA did not establish these guarantees.
- Coordinate the route and controls with TX-2 and 4.3.9H phase 6. Preserve the existing activation
  gates and obtain explicit approval for caching-policy, auth, schema and deployment changes.

This proposal changes no current behavior. ROADMAP §10.19 remains the governing scope and approval gate.
