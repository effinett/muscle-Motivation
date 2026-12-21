# Training Experience Redesign: TX-1 audit and proposal

Status: **proposal for owner review; no implementation authorized.** Reviewed against `main` 1f3e193,
the Phase 6 plan, and the offline audit in PR #180. This is a code and document audit, not observed
usability testing. Roadmap §10.17 governs scope and gates. The first-run introduction belongs to 4.3.8G;
behavior-based personalization remains 4.9.6.

## Current experience

- Home (`app.html`, `dashboard-model.js`) prioritizes an active workout, then completed-today status,
  an accessible Program recommendation, Program selection, or a generic training entry. “Choose a
  different workout” links to Train rather than directly to a chooser. A recommendation is not access
  or enrollment.
- Train (`workout.html`) has Today, Workouts and Programs tabs. Today places an accessible Program session
  or Program suggestion above Quick Session. Saved templates, history and custom exercises live under
  Workouts; Programs separates owned and browseable Programs. Alternate Program sessions remain harder
  to reach, and a suggestion can compete with a free user's immediate training action.
- Four dedicated Program pages and `program.html` for six catalog Programs use different page
  implementations. The generic page reads Program-scoped Routine names without prescriptions and starts
  an alternative with `mode=optional`; the launch boundary rechecks authorization. `schedules.js` remains
  the schedule source. Other Programs' per-frequency splits depend on roadmap §10.15; do not assume all
  ten already have identical capabilities.
- Quick Session, saved templates and the active workout live in `workout.html`. Shared
  `workout-history.js` renders Train and `workout-history.html` history, with edits and explicit
  save-as-Routine where available. A history record, reusable Routine and Program prescription are
  different objects. `routine-studio.html` is internal authoring, not the customer's Routine surface.
- Phase 6 plans a today-only home/gym switch and equipment-aware Swap/picker gating alongside length
  controls. The duration contract protects essential minimum sets and rest but does not guarantee legacy
  sessions fit. PR #181 finds strict gym truncation can remove needed work. Do not promise a length the
  selected Program cannot achieve or change legacy prescriptions as part of TX-2.
- PR #180 identifies no guaranteed offline reopen, unchecked set updates and online-only completion.
  Offline resume is a separate pre-launch track with unresolved identity, retention and sync decisions;
  the redesign must not describe a local edit as saved or synced without durable evidence.

## Proposed experience

Keep the four-destination bottom navigation and Train's three local tabs. Provide **one shared session
chooser**, directly reachable from Home, Train and Program pages. Group the accessible active Program's
actual split first, then other accessible sessions separately; preserve schedule ordering and IDs. Use
“Recommended next”, “Completed” and “Selected” only where supported by authoritative state. Explain
that an alternative does not advance the Program when that is its actual behavior; selection alone is
not completion.

Every Program entry opens consistent pre-start controls for **this workout**: session, length, setup
(home/gym where supported), a truthful estimate and Start. Default to profile settings, but changes affect
only this session. Show equipment assumptions and a route to the Profile equipment checklist without
silently changing ownership. Re-resolve when setup changes and explain a no-fit result. Unsupported
legacy Programs keep their supported behavior and honest estimates rather than offering a misleading
control. Starting rechecks authorization and eligibility; a cached chooser or copied URL cannot authorize
writes. An already-active workout takes priority, preserving explicit resume/discard behavior and avoiding
a duplicate start.

**Today:** lead with the accessible active Program's recommendation and direct Start, with the shared
chooser and controls beside it. Keep saved workouts and Quick Session close. Without an accessible active
Program, lead with Quick Session and saved workouts; make Programs a secondary discovery route, not an
interruption. If Programs are owned but none active, offer selection without blocking Quick Session.
Resume an active workout regardless of this hierarchy and show access/sync failures honestly.

**Program pages:** lead with the recommendation, controls, the person's applicable split and other
workouts. Retain all educational content in named guide sections. A shared shell for all ten is attractive
only after an inventory maps every page's content, access rules, schedule semantics and special features;
migrate incrementally with parity checks. Do not remove equipment-swap guidance until adaptive behavior
actually covers that Program. The short, skippable introduction belongs to 4.3.8G, not a second tour.

**Workouts and history:** keep saved templates, Quick Session, history, custom exercises and explicit
history-to-Routine conversion reachable and preserve their distinct semantics. Put valid canonical picker
matches before the custom-add invitation while retaining keyboard accessibility. Equipment requirements
remain shared; Bodyweight resistance does not mean equipment-free.

## State and access contract

| Situation | Leading action | Required behavior |
|---|---|---|
| Active workout | Resume | Avoid duplicate starts; show sync status only when established. |
| Entitled active Program | Recommended session | Shared chooser and supported controls; clear alternative-session progression semantics. |
| Individual purchaser | Accessible Program | Same training flow as a member for that Program. |
| Member with multiple Programs | Active Program | Other entitled Programs accessible; no implicit enrollment or switch. |
| Free or no accessible Program | Quick Session / saved workouts | Programs discoverable without exposing protected content. |
| Access unknown, expired or revoked | Honest unavailable/retry state | Fail closed for protected launches; a failed read does not prove no ownership. |
| Offline or pending sync | Resume only when approved reliability work supports it | Distinguish locally saved, syncing, synced and needs-attention; stale local access never authorizes a new paid start. |

Access comes from shared entitlement and server/RLS boundaries, not UI visibility. The chooser must
respect publication and Program-scoped Routine restrictions and never preload protected prescriptions for
an unentitled user. Loading, errors, empty states, expired sessions and partial availability need explicit
handling. Enrollment remains intentional. Cross-device state, concurrent tabs and in-progress sessions
need verification, not assumptions.

## Execution and acceptance after separate design approval

1. Inventory all ten pages: sections, CTAs, schedule behavior, access and educational content. Map safe
   shared seams and exceptions; check content and behavior side by side before replacing a page.
2. Specify and test the chooser and pre-start contract alongside Phase 6: frequency-specific schedule,
   recommended versus alternative mode, one-session length/setup, eligibility, failure and active-workout
   precedence. Reuse the existing launch authorization, `schedules.js`, equipment and duration rules.
3. Implement the entitlement-aware Today hierarchy and reachable Quick Session, templates, history and
   Programs. Preserve free access and keep sales secondary. Apply picker ordering without changing exercise
   identity or inviting duplicate customs.
4. Test free, individual purchaser, member, no active Program, multiple Programs, expired/revoked access,
   failed reads and active workouts across all entry points. Exercise supported frequencies, recommendation
   and alternative progression, home/gym eligibility, unsupported legacy plans, temporary overrides and
   re-entry. Confirm profile defaults remain unchanged.
5. Verify keyboard, screen reader, focus return, back navigation, small screens and slow connections;
   validate on real devices given recorded viewport-tool limitations. Check content parity and the offline
   track's honest state transitions during integrated launch certification.

TX-2 is coordinated with Phase 6 and requires Effi's separate design approval. Phase 5 storage and
policies, offline caching/auth/schema changes, activation, publication, deployments and migrations retain
their own gates. 4.3.8 copy lock follows TX-2 and the demo gate; coordinate Coach entry points with the
final layout. Gym Visual matching remains deferred until exercise requirements are finalized.
