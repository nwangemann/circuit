# circuit

@AGENTS.md

- Any change to `src/core`, `src/content`, features, dependencies or standards updates the matching doc in the same change.
- Significant decisions get an ADR in `docs/adr`.
- Run `npm run check` before declaring work done. For a scene change, also look at it in the browser preview and say what you saw.

## Session routine

1. If `dev/handoff.md` exists, read it first (the `handoff` skill says how to resume). Then read `dev/plan.md`: its "Next" line is the project state, and "How to work this plan" is the procedure. `dev/specs.md` has every size and number. `dev/` holds process notes; it is git-ignored, and committed files never link to it.
2. Load the `circuit-dev` skill before running anything.
3. Work through the steps in order, one checkbox at a time. Touch only what each step names. If a step seems to need something it does not name, write that in the plan's Inbox and ask, instead of widening the step.
4. After each step: run `npm run check`, commit, tick the step, update "Next" in the plan, then go on to the next step. Stop at a review point until the person has answered. Around 50% of the context window, tell the person and offer a handoff (see the workspace guidance on context windows).

New ideas go in the plan's Inbox, not in the current step. Manual checks (what only a person or a real device can judge) go in the plan's last section and never block other work.
