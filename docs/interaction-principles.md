# Interaction principles

Approved product direction: simple, intuitive taps, holds and drags instead of a dashboard crowded with buttons. This supplements serving-lifecycle.md.

- Tap records an ordinary action; second tap reverses the exact preceding action when safe and applicable. Hold reveals contextual controls; drag adjusts; release commits one event. No routine save/lock confirmations.
- Gesture semantics remain consistent across feeding, journal and care. Care/medication corrections are auditable and distinct from new administrations; never infer that undo reverses a physical action.
- Progressive disclosure: keep product configuration, detailed history, correction tools and advanced settings out of the ordinary feeding path.
- Preserve accessible keyboard, screen-reader and non-drag alternatives through contextual controls. Do not rely on color alone. Avoid gesture conflicts with scrolling and browser navigation; test pointer cancellation and accidental taps.
- Automate timestamps, daily plan generation and local-day rollover. Keep optional observations and reconciliation unobtrusive. No mandatory daily questionnaires or engagement incentives.
- Routine actions must remain usable without animation or network connectivity. Indicate pending sync and conflicts without falsely claiming saved server state.

Implementation and usability testing pending.
