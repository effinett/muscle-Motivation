# Free resource and setup review · #231

Draft for isolated QA. No live migration or campaign is authorized. The public
guide is a static document with a contact step. Its source remains inspectable.
A guide link can be shared for seven days. Neither resource is a paid entitlement.

## Nutrition decisions

The public calculator, onboarding and Profile recalculation use targets.js. The
previous onboarding arithmetic is archived in fixtures/targets-before-231.txt.
These estimates change only when generated or recalculated. There is no batch
rewrite of members' targets.

- Keep Mifflin as the default. [Frankenfield et al.](https://pubmed.ncbi.nlm.nih.gov/15883556/)
  found it comparatively reliable among tested formulas, with individual errors.
  Use the existing lean-mass estimate only with a body-fat entry. The form
  advises leaving uncertain values blank. No measurement quality is inferred.
- The legacy step multipliers, exercise factors and fat-loss/recomposition
  percentages remain assumptions. Test measured intake and weight trajectories
  before claiming accuracy. Overlap between steps and training is unresolved.
- A synthetic 35-year-old male, 185 lb, 5 ft 11, lowest step band, four high
  intensity 45-minute sessions, changed from 2,617 to 2,248 kcal at 19.9 vs 20%
  body fat under the original muscle-gain rule. The draft gives 2,568 and 2,566.
  The smaller discontinuity is measurable. Clinical superiority is unproven.
  The provisional 5% training surplus was one arm in a [small, short study](https://pubmed.ncbi.nlm.nih.gov/37914977/).
  Maintenance is the starting estimate with zero training. The draft removes the
  two-day penalty because [frequency alone poorly indicates training stimulus](https://pubmed.ncbi.nlm.nih.gov/30558493/).
- Weight-based protein defaults are upper-end heuristics. [Morton et al.](https://pubmed.ncbi.nlm.nih.gov/28698222/)
  do not establish a universal optimal intake during energy restriction. The
  [dietary reference ranges](https://www.ncbi.nlm.nih.gov/books/NBK56068/)
  inform the energy-share cap, 30% at 18 and 35% thereafter. They are not medical
  limits. Review very high weights and unusual combinations with a dietitian.
- Follow [NIDDK's planner scope](https://www.niddk.nih.gov/health-information/weight-management/body-weight-planner)
  for adults. Pregnancy and breastfeeding exclusions are notices only. Before
  launch review handling of those exclusions, younger existing accounts,
  missing demographics and very low or high estimates with qualified reviewers.
- The 28-day trend is advisory. Four weights per week, full log confirmation,
  a 0.5% stability band and 5% intake comparison are product heuristics. Check
  against representative longitudinal data before automating any adjustments.

## Release checks

1. Review the pending SQL against the current schema, backups and grants.
   Check case-insensitive duplicate emails first. Coordinate the Store switch
   because the migration revokes direct browser inserts. Apply only after
   separate authorization in each environment. Preserve existing leads.
2. Use synthetic QA identities. Set a unique MM_RATE_SECRET for that environment.
   MM_LEAD_ADMINS is a server-only comma-separated allowlist, additionally
   requiring verified identity and MFA. Studio itself requires author access.
   Confirm direct access is denied to visitors and normal members. Verify
   accounts, earlier purchases, refunds, missing Stripe sessions, and repeat
   requests. The report shows a checkout after the first lead, not settled
   revenue or campaign causality. Linking currently occurs on signed-in Home.
3. Keep all real mail credentials out of QA. The draft tests use synthetic
   transport. Production delivery needs MM_FROM, RESEND_API_KEY and explicit
   MM_GROWTH_MAIL activation. Provider acceptance does not prove inbox delivery.
   Test retries and bounce handling before rollout. No automatic retry queue.
4. Follow-up requires a confirmed opt-in and separate MM_FOLLOW_SECRET and
   MM_POSTAL_ADDRESS. No scheduler is configured. Test the unsubscribe and
   confirmation flows, opt-out races, suppression and retention before scheduling.
   No SMS transport. Review consent wording, phone verification, privacy notice,
   expiry cleanup for drafts and rate buckets, and lead retention before launch.
5. Test installed iOS and Android PWA termination and offline resume with synthetic
   accounts. A cleared browser can lose local progress. Anonymous copies stop at
   email binding. Pending verification remains bound to the originating session.
   Cross-device restore requires an authenticated, synced draft and network access.
   Validate the native lifecycle separately when a native target exists.

## Privacy and isolated QA checklist for #238

- Calculator visitors receive a generic calculator link. Use Copy my numbers for a local copy. The lead request omits estimates and goal. Older valid payloads are accepted without copying those fields to the lead or message. Existing records are unchanged. Account onboarding still uses the visitor's answers when they choose to continue.
- Confirm the existing MM-QA project identity with the current QA owner before using it. Keep the shared workout deployment intact. Use a separate isolated build with no production keys, external mail, payment or analytics credentials. A static web preview alone cannot exercise the growth API. Check the environment guard and API routing first.
- With separate database approval, check schema compatibility and duplicate normalized addresses before any pending SQL. Use two synthetic users and an anonymous client. Verify that only the owner can resume their draft, completion removes it, stale writes cannot revive it and no client can read leads. Check expiry separately from physical deletion.
- Exercise guide, Store and calculator with neither choice, each choice alone and both. Inspect synthetic transport for no targets, confirm only by explicit action, then withdraw and repeat capture. Ensure withdrawal persists. Rechecking before sending narrows the race but cannot cancel a provider request already underway.
- Block marketing until versioned evidence binds each channel to the disclosure, timestamp, source and destination, and suppression, provider failures and retention have passed review. The current request version and aggregate sources alone cannot prove this. SMS remains off. Record only redacted pass/fail evidence and the tested revision.

### Resource email retry checks

Only requested guide and calculator mail gets one short retry on a network error or HTTP 500, 502, 503 or 504. Both attempts share a five-second deadline, provider key and body. A Retry-After header, rate limit, timeout or permanent error stops retries. Repeat requests within one UTC minute use the same key for unchanged content. A later minute can send a new copy. This is not a durable queue. Marketing gets no inline retry. Keep external sends disabled in QA. Check provider acceptance separately from inbox delivery, complaints and bounce suppression.
