# Muscle Motivation 2.0 · Launch UX review

Decision draft, December 28, 2026. Supports [TX-1](https://github.com/effinett/muscle-Motivation/pull/184) and [roadmap §10.17](ROADMAP.md#1017). The roadmap retains control of scope and sequence. The Home design decision below is owner-approved. Full TX-2 implementation and certification remain separate.

## Build the first complete workout journey

Start with the approved four-screen visual direction. Refine the interface around one session from Home through Train, Start, logging, interruption, Resume and completion. Design the chooser and the adaptive controls together. Use the same state and eligibility checks on Home, Train and Program pages. Keep the current workout visible before recommending another one. Preserve one-session overrides when resuming without changing profile preferences.

1. **Home.** Keep the dashboard clean, without dumbbell artwork or a body avatar in its workout card. Place a compact initials/profile button in the upper-right corner of the header, opening existing profile and settings destinations. Preserve the four main navigation tabs for fitness. Keep the shared silver-white segmented avatar on Progress for interactive anatomical measurement selection. Support both dark and daylight views. This supersedes the earlier Home artwork and upper-right-header direction (owner approval, December 28, 2026). Show the recommended session, its duration and the next action. When a workout exists, lead with Resume. Keep Quick Log directly available.
2. **Train.** Lead with the member's actual split. Give people without a Program Quick Session and their own workouts first. Show one chooser with the session, supported lengths and today's setup. Give a clear reason and a way to change setup if no workout fits. Recheck access and fit at Start. Never let a second tap create a second workout.
3. **Active workout.** Keep the rest timer anchored during scroll and keyboard use. Demo playback belongs inside exercise details. A late thumbnail must not move set controls. Return to the same exercise after closing a demo or Coach. Keep swap, remove and log actions distinct.
4. **Nutrition and Progress.** Keep Quick Log text, photo, search and barcode together. Show editable estimates before photo confirmation. Use a unified Progress readout, green charts with readable labels and values, selectable anatomical regions and collapsed history. Mirror selected regions in a labeled list.
5. **Coach.** Use the same entry point wherever the surface supports it. Explain one recommendation using available evidence. Make missing data clear. Keep training and meal changes under user control. Validate the entry point with the invitation-only pilot before locking it.

## Nine principles to test

| Principle | Observable acceptance check |
| --- | --- |
| Jakob’s law | Home, Train, Nutrition and Progress keep their order and house, dumbbell, utensils and trend icons. The top-right initials control opens Profile; returning from a sheet restores focus and scroll position. |
| Hick’s law | One primary action fits each state. A returning lifter sees Resume without choosing a program. Alternatives and advanced controls remain reachable. |
| Fitts’s law | Aim for at least 44 × 44 CSS pixels on touch controls. Test adjacent set, swap and delete controls one-handed on a narrow phone with the keyboard open. |
| Von Restorff effect | One primary action stands out. Use text and icons as well as color for saved, pending, failed and selected states. Reserve red decoration for meaningful emphasis. |
| Doherty threshold | Set a design target of visible acknowledgement within 400 ms even on a slow connection. Measure tap to first feedback separately from completion. Show pending until the write succeeds. |
| Miller’s law | Group session settings, set fields and meal estimates by task. Keep prior values and units visible. No step should require memorizing a number from another screen. |
| Goal-gradient effect | Advance completed sets only after a set is logged. Undo, removal and swaps update the count accurately. Distinguish local progress from synced progress. |
| Aesthetic–usability effect | Review dark and daylight views with large text. Keep the same hierarchy, spacing and typography. Check chart contrast and readable labels with color removed. |
| Peak–end rule | End on one accurate accomplishment and a clear next step. A pending sync gets a recovery path. Avoid false records, invented progress and forced upsells. |

## Motion and verification

Use press feedback, tab indicators, expanding cards and buttons, icon transitions, number changes and directional slides to explain a state change. Reserve animated sorting and drag-and-drop for real reordering with accessible move controls. Only consider magnetic effects and spotlights on pointer devices where they improve targeting without moving the hit area. Make transitions interruptible. Reduced motion must retain all information with no movement required. Never delay logging, saving or timers for animation.

Test with a free user, a member with a supported setup, someone missing equipment and someone resuming after interruption. Exercise offline close and reopen, repeated Start and Add taps, slow media, failed save, screen reader, keyboard and reduced motion. Compare the same flow at 320 and 390 CSS pixels in both themes. Record observed results and device details before sign-off.
