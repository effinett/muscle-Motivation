# Home Fat Loss — exercise requirements (document level)

> **Status: requirements only (2026-12-06).** Roadmap 4.3.9-L (`home_fat_loss`, planned, not authored).
> Owner direction 2026-12-06: set Home Fat Loss's exercise requirements at the document level now, so the
> Gym Visual purchase list and catalog release 3 cover it without waiting for its Routines. No Routine,
> migration or Program row is created by this document. The sessions themselves are written later, with
> a distinct, reviewed split for each supported day count (4.3.9H rule, owner 2026-12-02).

## 1. What the Program is for

Fat loss at home for a beginner–intermediate: keep muscle while in a calorie deficit (strength work on
every major pattern, with progressive overload), plus enough extra work to raise weekly activity. Its
purpose is **strength-led fat loss**, not cardio classes: that is what separates it from Bodyweight Fat
Loss.

**Equipment (already published on the Program page, `program-page.js`):** a set of dumbbells, a long
resistance band and a mini band. No bench or furniture needed; a door anchor is optional.

## 2. Setups to support or evaluate (owner direction 2026-12-06)

| Setup | Items | Status |
|---|---|---|
| **Program kit** | dumbbells, long band, mini band | Primary: every session must be complete with this kit |
| C / D (reference / fully equipped home) | kit + bench, door anchor, sliders (+ pull-up bar, step) | Supported: better options where the extra items help |
| A (dumbbells only) | dumbbells | **Evaluate.** Supported if the sessions keep their purpose without bands |
| BW (no equipment) | — | **Evaluate.** If a session loses its strength purpose, recommend Bodyweight Fat Loss instead (principle below) |

**Principle (owner, 2026-12-06):** never force a Program to support an equipment combination that
compromises its training purpose. A setup that can't keep Home Fat Loss strength-led is not offered;
the person is pointed to a more suitable Program.

## 3. Movement requirements per session type

The planned schedule names Upper A, Upper B, Lower A, Lower B (plus a conditioning or core session for the
higher day counts, to be reviewed). Each row is a slot the session must fill. The coverage columns show
the live 177-exercise catalog under the shared equipment rules (`program-variants.js`). Exercise names are
catalog names.

### Upper (A and B)

| Slot | Kit (DB + bands + mini band) | A (DB only) | BW |
|---|---|---|---|
| Horizontal push | Dumbbell Floor Press, Push-Up and its regressions (Knee, Incline at C) · Band Chest Press (bands; anchor optional)¹ | Floor Press, Push-Up family | Push-Up, Knee, Wall, Close-Grip Push-Up |
| Horizontal pull | Dumbbell Row, Bent-Over Row · Band Row with an anchor (C) | Dumbbell Row, Bent-Over Row | **None** (honest limit; no safe equipment-free row) |
| Vertical push | Dumbbell Shoulder Press, Arnold Press | Same | Pike Push-Up, Pike Lean |
| Vertical pull | Band Lat Pulldown with the door anchor; Pull-Up with a bar (D); without either, a documented row restructure² | Documented row restructure² | **None**: accepted limitation² |
| Rear delt / upper back | Rear Delt Fly, **Band Pull-Apart** · face pull is a catalog-audit candidate | Rear Delt Fly | None |
| Arms (one each, optional at short lengths) | Curls, Hammer Curl, Band Curl · Overhead Extension, Kickback, Band Triceps Extension | Dumbbell versions | Close-Grip Push-Up only (triceps) |
| Lateral delt (optional) | Lateral Raise, Band Lateral Raise | Lateral Raise | None |

¹ **Reconciled 2026-12-06.** The Program pages say Band Chest Press works without an anchor (band wrapped
behind the upper back); the shared equipment rules now agree: bands with a door anchor, **or** bands alone.
The catalog's instructions describe only the anchored setup; adding the wrapped setup is a catalog text
change for release 3, which needs its own approval.

² **Decided (owner, 2026-12-06).** With a door anchor (and bands), the vertical pull is **Band Lat Pulldown**;
with a pull-up bar, the Pull-Up path applies (ability-gated at every experience level). With the kit but
**no door anchor**, the slot becomes an appropriate **row**, recorded as an explicit, documented restructure
(it is not a vertical pull and is not presented as one). With **no equipment**, the pulling limitation is
accepted: no unsafe or misleading substitute (no door or towel rows).

### Lower (A and B)

| Slot | Kit | A (DB only) | BW |
|---|---|---|---|
| Squat | Goblet Squat, Dumbbell Squat, Band Squat | Goblet, Dumbbell Squat | Bodyweight Squat, Wall Sit |
| Hinge | Dumbbell RDL, Single-Leg RDL · Hip Thrust needs a bench (C) | Dumbbell RDL, Single-Leg RDL | Glute Bridge, Single-Leg Glute Bridge · **bodyweight good morning and single-leg RDL are audit candidates** |
| Single-leg | Reverse, Split, Walking, Lateral Lunge · Bulgarian Split Squat and Step-Up need a bench or step (C/D) | Same lunges | Reverse, Split, Forward, Lateral Lunge |
| Glute / abduction | **Standing Hip Abduction (mini band)**, Glute Bridge · band glute kickback is an audit candidate | Glute Bridge, Single-Leg Glute Bridge | Glute Bridge · **side-lying hip abduction and donkey kick are audit candidates** |
| Hamstring curl (optional) | Slider Leg Curl at C; Hamstring Walkout | Hamstring Walkout | Hamstring Walkout |
| Calves (optional) | Standing / Single-Leg Dumbbell Calf Raise | Same | Bodyweight Calf Raises |

### Core and conditioning (every session's finisher, and the extra sessions at higher day counts)

| Slot | Every setup |
|---|---|
| Core (anti-extension, flexion, rotation) | Plank, Side Plank, Dead Bug, Bird Dog, Reverse Crunch, Bicycle Crunch, Russian Twist, Mountain Climber |
| Low-impact conditioning | March in Place, Step Jack, Brisk Walk, Mountain Climber |
| Higher-impact conditioning | Jumping Jack, High Knees (with low-impact options always offered) |
| Loaded carry (kit and A) | Farmer Carry |

## 4. What this means for the catalog and the Gym Visual list

| Finding | Effect |
|---|---|
| Every **kit** slot is covered by the live catalog, the vertical pull through the owner's decision (², §3) | No catalog addition is required for Home Fat Loss to exist as specified |
| Candidates that would improve it: band face pull, band glute kickback, side-lying hip abduction, bodyweight donkey kick, bodyweight good morning, bodyweight single-leg RDL | Already in the comprehensive catalog audit (owner 2026-12-06); each is judged on movement quality, equipment, progression and redundancy before approval |
| **A (dumbbells only)** loses the mini-band abduction and the band pull-apart; the vertical pull is the same limit Muscle Gain already accepts | Viable with Rear Delt Fly and the bridge family; to be confirmed when the sessions are written |
| **BW** has no row and no vertical pull, and only body-weight loading for the legs | Likely **not** offered for Home Fat Loss: a no-equipment version would be Bodyweight Fat Loss under another name. Recommend Bodyweight Fat Loss instead, unless the trainer review finds otherwise |
| Exercises Home Fat Loss will use that are not yet in the Gym Visual match list | None beyond the audit candidates above; the deduplicated purchase list covers it |

## 5. Open for trainer review (not decided here)

1. Whether A (dumbbells only) is offered, after the sessions are written.
2. Whether BW is declared "not offered" for Home Fat Loss, with Bodyweight Fat Loss recommended.
3. The weekly split per day count (2–6), each distinct, with conditioning placement.
4. Which audit candidates, once approved, replace a current option.
