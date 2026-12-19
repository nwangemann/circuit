# 23. The size budget is 400 kB

- Status: accepted
- Date: 2026-12-19
- Sets the total in the size budget of [ADR 3](0003-rendering-stack.md).

## Context

The scene, the lit look, the lens, the guided lap, the nights and the sound added code to the lazily loaded part of the bundle. The shell, which paints the resume, is unaffected and stays under 75 kB.

## Options

- **Hold the old total and cut features.** Loses the features the visitor asked for.
- **Raise the total and keep the shell's ceiling.** The cost lands only where it is loaded on demand.

## Decision

The total ceiling on gzipped JavaScript is 400 kB, set in `scripts/size-check.mjs` and described in [standards](../standards.md). The shell's ceiling of 75 kB does not change, and the shell still may not import `core/layout.ts` or `core/track.ts`. The sound's engine loads only when the visitor switches sound on.

## Consequences

- `npm run size:check` prints each package's share and fails above either ceiling.
- A feature that would take the total past 400 kB needs a cut or a new ADR.
