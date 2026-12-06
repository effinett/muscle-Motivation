# Adaptive Programs — Phase 4 owner conditions (Muscle Gain home pilot)

> **2026-12-06, owner:** the Phase 4 home workouts are **approved in principle, with conditions**.
> This document records the conditions and the work they need. Nothing here changes a workout, a
> migration or production. Roadmap 4.3.9H; package: `docs/adaptive-programs-phase4-review.md`.

## 1. The conditions

| # | Condition (owner wording, condensed) | Status | When it must be met |
|---|---|---|---|
| C1 | Ability-based chin-up and every other ability-gated exercise selection apply to **every experience level**, not only beginners | **Open**: today the gate runs for beginners only (below) | Before activation (phase 8); built in phase 6 with the engine |
| C2 | Review the two-minute duration tolerance against the established **never over the selected length** principle | **Reviewed below**; needs the owner's choice | Before phase 5 applies the variant rows (`length_plan` is stored there) |
| C3 | Keep the 13 workouts as the **baseline**; after catalog release 3, a **targeted** optimization is allowed where genuinely better substitutions become available | Recorded | After catalog release 3; each change goes through the normal review |

## 2. C1: ability gating today

`program-variants.js` gates exercises on ability only through a session's beginner option (the
`written_needs_ability` flag) and one `ABILITY_REQUIREMENTS` entry (Negative Chin-Up, `chin_up_top`).
The Phase 4 matrix checks "no ability-gated exercise in a **beginner** week". Run against the full
matrix (13,312 adapted sessions, 2026-12-06), **intermediate** weeks include:

| Exercise | Intermediate sessions | Setup |
|---|---|---|
| Chin-Up | 1,424 | Any kit with a pull-up bar (D) |
| Hanging Knee Raise | 568 | Same |

An intermediate lifter who can't yet do a chin-up would get one. Required before activation:

1. One ability rule for every experience level. A gated exercise is chosen only when the person's
   recorded ability includes it. Otherwise the slot's ability fallback is used (Negative Chin-Up, then a
   row, as the beginner path does today).
2. The ability set (the shared `ABILITY_REQUIREMENTS` map) covers Chin-Up, Pull-Up, Dips, Hanging Knee
   Raise and Hanging Leg Raise, not only Negative Chin-Up. Where an ability is recorded, and how a
   person confirms it, is a phase 6 design point (a profile answer or demonstrated history).
3. The matrix check becomes "no ability-gated exercise without the ability", for every experience
   level, plus a case where the ability is held.

## 3. C2: the two-minute tolerance

**Background.** `workout-duration.js` allows an adapted session to end up to 2 minutes past the chosen
length (`OVER_TOLERANCE_SEC = 120`) unless the plan sets `overToleranceSec: 0`. The owner-approved Fat
Loss Blueprint and Glute Builder plans set 0 ("never longer than the chosen length"). The live **gym**
Muscle Gain plans (16, production, read 2026-12-06) do not, so they use the 2 minutes. The home draft
inherits Muscle Gain's plans.

**Experiment (2026-12-06).** The full Phase 4 matrix (5,120 week cells) was run twice: as drafted, and
with `overToleranceSec: 0` on every home plan.

| | As drafted (2 min) | Never over (0) |
|---|---|---|
| Hard checks | 5,120 / 5,120 pass | 5,120 / 5,120 pass |
| Cells where a session ends past the chosen length | 3,067 (60%): 1,858 by up to 1 min, 1,209 by 1–2 min | **0** |
| Volume review triggers at 30 / 45 / 60 / 90 min | 240 / 520 / 288 / 1,540 | **1,460 / 1,264 / 608** / 1,548 |
| A movement pattern dropped from the week (new) | none | at 30 min: lunge (6 days), vertical push (4 days), isolation (3 days), core (2–3 days); at 45 min: carry (3 days) |

**Reading it.** Never-over is achievable with no hard failure, but the minutes come from the shortest
sessions. At 30 and 45 minutes some weeks lose a movement pattern entirely, and volume falls further
below the gym version. At 60 the cost is modest. At 90 there is none.

**Options for the owner**

| Option | Effect |
|---|---|
| **A. Never over, everywhere** (as Fat Loss and Glute Builder) | Matches the established principle exactly. Accepts the 30/45-minute coverage and volume losses above, or needs those short sessions re-authored so the essentials fit |
| B. Never over, plus re-authoring the 30 and 45-minute length plans so each week keeps every pattern | Principle kept without the losses. More authoring: the affected plans get reviewed again |
| C. Keep 2 minutes for this Program | Matches the live gym Muscle Gain plans. Departs from the principle; 60% of week cells run up to 2 minutes over |

**Recommendation: B.** It keeps the principle the owner set, and it fixes the real issue: some 30 and
45-minute plans carry more than fits. Until the owner chooses, the draft stays as reviewed (C3 baseline).
If A or B is chosen, the `length_plan` values change before phase 5's p5_4 is applied: that file embeds
them and is regenerated. Whether the **gym** Muscle Gain plans should also move to never-over is a
separate question. They are locked and live, so it is not changed here.

## 4. C3: baseline and later optimization

The 13 reviewed home workouts are the baseline. After catalog release 3, an exercise may replace a
current choice only where it is a genuinely better substitute: a direct or close match under the shared
suitability rule where today's is related or a restructure, or a better fit for the session's purpose.
Each such change is listed against the baseline, rerun through the full matrix, and reviewed like any
content change. Nothing is swapped just because a new exercise exists.
