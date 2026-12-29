# Progress 2.0 acceptance check

Every requirement of the body map specification and of the reviews after it, against what PR #241 actually does.
Checked on 2026-12-29. Preview: `docs/prototypes/body-map/index.html`.

**How to read it.** *Pass*: built and checked. *Outstanding*: built, but a named check or approval is missing.
*Fail*: does not meet the requirement. "Browser" means two engines imitating phone and desktop screens: Chromium
(Chrome) and WebKit 26.6 (Safari's engine, the Linux build). **No row was checked on a real iPhone.**

**Result: 72 pass, 7 outstanding, 0 fail.**

## Latest review

| Requirement | Status | Evidence |
|---|---|---|
| Rear view says "Chest circumference" | Pass | Browser |
| No red fill on the rear, tape and label stay | Pass | Browser, unit test |
| Same chest number and history from both sides | Pass | Browser: the panel is identical |
| Training opens on direct sets this week | Pass | Browser. A week starts on Sunday, as on Home |
| This week, last 7, 30 and 90 days | Pass | Browser, unit test. Seven days are exactly seven, today included |
| Graph range independent of that choice | Pass | Browser |
| No dashed drop to an unfinished week | Pass | The graph holds finished weeks only |
| "This week so far" apart from the graph | Pass | Browser |
| A finished week with no training stays a zero | Pass | Unit test, browser |
| Solid and tinted labels compared | Pass | Switch in the preview. The app uses tinted |
| Tape, side marks, small text and turn button refined | Pass | Before and after pictures |
| No control covers the avatar | Pass | Browser, 828 page states |
| Migration for nine measurements, sides, custom muscles | Pass | `supabase/pending/progress_measurements_and_custom_muscles.sql`, not applied |
| Backward compatibility, recovery, history, authorization verified separately | Pass | `verify-progress-migration-full.sh`, 20 checks. Also fails on three deliberately broken migrations |
| Same database checks on PostgreSQL 17, which production runs | **Outstanding** | Only 16 is available here |
| Release order and rollback | Pass | [Release plan](progress-2-release-plan.md) |
| Six muscle corrections as an isolated proposal after Release 4 | Pass | `supabase/pending/catalog_secondary_muscles.sql`, 22 checks, not applied |
| The other 32, one by one, with reason and effect | Pass | [Audit](exercise-muscle-audit.md) |
| Measured effect on all Programs | **Outstanding** | Weekly volume is measured for the three Programs whose sets are in this repository. For the other six only their use of the exercise is known |
| Regression check of Home, Train, Nutrition, Progress | Pass | Home, Train, Nutrition and History are pixel-identical to the live app at three widths. Progress is the page that changed |
| WebKit | Pass | Every browser check repeated, 0 problems. Home, Train, Nutrition and History are pixel-identical to the live app there too. The finger-swipe check ran in Chromium only |

## Design

| Requirement | Status | Evidence |
|---|---|---|
| Design 2.0 colors | **Outstanding** | By decision: the app keeps its current colors until the shared rollout. The preview shows both |
| Bebas Neue titles, Barlow text | Pass | Shared app styles |
| Approved silver avatar unchanged | Pass | Same drawing, `body-map.js` |
| No glow, clutter or excess red | Pass | Red marks the selection and the main button only |

## 1. Two modes

| Requirement | Status | Evidence |
|---|---|---|
| Measurements and Training control above the avatar | Pass | Browser |
| Measurements first, last choice remembered | Pass | Browser, including a reload |
| One avatar, separate mappings and panels | Pass | Unit test |
| Front and back | Pass | Browser |

## 2. Measurements

| Requirement | Status | Evidence |
|---|---|---|
| Nine categories with the specified muscles and exclusions | Pass | Unit test per category, tapped one by one in the browser |
| Tape where it belongs | Pass | Pictures |
| No circumference for back, lats, single arm or leg muscles and so on | Pass | Unit test |
| Left and right for arms, forearms, thighs, calves | **Outstanding** | Works. Stays hidden in the app until the migration is approved |
| Forearms and calves can be saved | **Outstanding** | Same |
| Old entries never become a side | Pass | Unit test, database check |

## 3. Training

| Requirement | Status | Evidence |
|---|---|---|
| Twelve groups with the specified muscles and exclusions | Pass | Unit test per group, tapped one by one in the browser |
| Whole Back with its inner lines, without neck, rear shoulders, arms, glutes, obliques | Pass | Unit test, picture |
| Traps inside Back, no small subdivisions | Pass | Unit test |
| Room for finer regions later | Pass | A region is an entry in `body-regions.js`. No new drawing needed |

## 4. Selection

| Requirement | Status | Evidence |
|---|---|---|
| By muscle, by label, by menu | Pass | Browser: every region by tap and by label at four widths, menu by keyboard |
| Muscle, label, panel, graph and buttons follow | Pass | Browser |
| Everything else stays silver, one selection at a time | Pass | Browser |
| Both sides light up, one side can be inspected | Pass | Browser. The other side stays faint, because the label line points to a fixed spot that can be on it |
| Selection survives front and back, with a way back | Pass | Browser |
| Only clear matches carry over between modes, never Back to Chest | Pass | Unit test for every pair |

## 5. Labels

| Requirement | Status | Evidence |
|---|---|---|
| Labels never overlap, readable on small phones | Pass | Browser, 320 to 1280 wide, inches and centimeters |
| Lines never cross and never touch text | Pass | Browser, every pair. The check found and we fixed a line touching "circumference" |
| Anchors on the right muscle | Pass | Browser: tapping each anchor selects its own region |
| Active label red | Pass | Tinted surface with a red border |
| Only regions visible from this side | Pass | Unit test |
| No invented percentages, scores or recovery | Pass | Every number is a count or a sum of logged sets |

## 6. Panel

| Requirement | Status | Evidence |
|---|---|---|
| Measurement: name, value, unit, both changes, date, graph, log, history, edit, delete, how to measure | Pass | Browser |
| Inches and centimeters, exact both ways | Pass | Unit test, every 0.1 step |
| No change is called good or bad | Pass | Unit test |
| Training: last trained, frequency, sets, volume, strength per exercise, best sets, recent workouts, exercises, graph | Pass | Browser |
| No combined strength score | Pass | Unit test |
| Direct and assisting sets apart, no double counting | Pass | Unit test |
| Exercise labels audited | Pass | [Audit](exercise-muscle-audit.md) |
| Forearms and Neck can show training | **Outstanding** | No catalog exercise has either as its main muscle, so both honestly read 0 until exercises are added |
| Honest empty states | Pass | Browser |

## 7. Graph

| Requirement | Status | Evidence |
|---|---|---|
| Green line, soft fill, few grid lines | Pass | Pictures |
| Readable dates, values, units and scale | Pass | Browser |
| Touch and keyboard inspection, clear selected point | Pass | Browser |
| Ranges | Pass | Browser |
| Straight lines between real points only | Pass | No smoothing. Every point is marked |
| None, one or many entries | Pass | Browser, unit test |

## 8. Motion and accessibility

| Requirement | Status | Evidence |
|---|---|---|
| 180 to 250 ms, can be interrupted, off with reduced motion | Pass | Browser, styles |
| Targets of 44 px or more | Pass | Browser. Front and Back are 44 high and at least 40 wide |
| Keyboard, names, state not by color alone | Pass | Browser |
| VoiceOver on an iPhone | **Outstanding** | Needs the device |
| Nothing moves on selection, scrolling is never blocked | Pass | Browser: figure stays put for every region, a swipe that starts on it scrolls (Chromium) |
| Fast with a long history | Pass | 1,668 workouts: 81 ms |

## 9 and 10. Structure and scope

| Requirement | Status | Evidence |
|---|---|---|
| Separate lists for drawing, measurements, groups, exercises, labels, panel | Pass | [Architecture](architecture.md) |
| No second copy of the avatar | Pass | Unit test |
| Preview runs on invented data that never reaches the app | Pass | Unit test |
| No coaching, recovery or subdivision analytics yet | Pass | Not built |

## 11. Verification and deliverables

| Requirement | Status | Evidence |
|---|---|---|
| Ten required views | Pass | Pictures in the pull request handoff |
| Small and large phones, desktop | Pass | 320, 375, 390, 430, 1280 |
| Preview, mapping table, files, limits, order of release | Pass | [Preview notes](prototypes/body-map/README.md), PR #241, [release plan](progress-2-release-plan.md) |

## On a real iPhone, before merge

1. Open Progress from the installed app. Tap every label once, front and back.
2. Start a scroll on the figure, on a label and on the graph. The page must move each time.
3. Drag a finger along the graph. The number must follow.
4. Open the period menu and the log sheet with the keyboard up. Nothing may hide the Save button.
5. Go through Home, Train, Nutrition and Progress, then back. Nothing may stay pressed or stuck.
6. Turn on VoiceOver and pick a region from the menu.
