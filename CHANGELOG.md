# Changelog

## Unreleased

### Foundation

- Project scaffold: Vite, React, strict TypeScript, oxlint, Prettier, Vitest, Playwright, commit hooks and docs.
- Resume content as typed data (`src/content`), the same as in the sibling project trail.
- Pinned repositories fetched by `npm run pinned` into `src/content/pinned.json`.
- The monogram's letters (`src/core/monogram.ts`) and the favicon that shows them.
- The shell: the plain resume, the link scheme and its store, the dock, keyboard and gesture stepping, the status line, the WebGL fallback, the adaptive resolution governor and the `?perf` overlay, copied from trail with their tests. The palette is this world's. The scene is a placeholder.
- The track as pure maths (`src/core/track.ts`): the centre line, distances along the lap, the nearest point on it, the grid position and an SVG outline.
- Wall contact slides: a glancing touch turns the car along the wall and costs almost no speed, a square hit takes most of it. The simulation reports each contact so the scene can show it.
- The car's motion as pure maths: the arcade model (`src/core/car.ts`), its fixed 120 Hz step with interpolation (`src/core/sim.ts`), the ground and the solid things (`src/core/layout.ts`), and a test driver that proves the circuit can be lapped flat out (`src/core/driver.ts`).
- Agent instructions, the project skill, six decision records, and the architecture and standards pages. `npm run content:diff` compares the content with trail's.
