# Standards

- Strict TypeScript with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.
- Components PascalCase, modules camelCase, named exports.
- `src/core` stays free of React, three and DOM imports and is unit-tested. `src/content` holds all resume text.
- One source of truth each: content in `src/content`, the track in `src/core/track.ts`, positions and camera stations in `src/core/layout.ts`, the car's handling in `src/core/car.ts`, links in `src/core/route.ts`, colours in `src/core/palette.ts`.
- Per-frame code mutates refs and reused objects; it allocates nothing and never sets React state.
- Tone: all visible text is plain, professional and neutral. The theme is visual.
- Branding: nothing from the real sport. No series, team, circuit or sponsor names or marks; the visitor's own name, monogram and skills take their place.
- Accessibility: everything the scene offers is reachable by keyboard and by screen reader through the DOM (dock, panels, plain resume), without driving. Visible focus ring, WCAG AA text contrast, and `prefers-reduced-motion` replaces camera travel with a cut.
- Conventional Commits. `npm run check` must pass before every commit (pre-commit hook) and in CI.
- Every data source is recorded in `docs/data-sources.md`; every dependency in `docs/dependencies.md` (`npm run docs:check` enforces this).

## Budgets

`npm run size:check` (part of `npm run check`) builds the app and fails when the gzipped JavaScript passes a ceiling: 73 KB to paint the resume (ceiling 75) and 342 KB in all (ceiling 345). The total includes the lit look (bloom, a tone curve and wet tarmac), which is a chunk of its own that loads only on the tiers that draw it ([ADR 12](adr/0012-lit-look-and-tiers.md)). The total's ceiling sits just above today's size, under the budget below: it was raised for the guided lap, the seven skies, the lens, the rain and the sound, and sound is a chunk of its own that loads only when it is switched on; it came down by 19 KB when the build began to trim three.js's shader library ([ADR 3](adr/0003-rendering-stack.md)). A ceiling is raised on purpose, in the change that needs it, and never past the budget below. The script also prints where the bytes go: three.js is 118 KB, React and React DOM 65 KB, React Three Fiber 51 KB and this project’s own code 100 KB.

| What                                                                                            | Budget                                         | Checked by                                     |
| ----------------------------------------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------- |
| JavaScript needed to paint the plain resume (gzipped)                                           | 80 kB                                          | `npm run size:check`                           |
| All JavaScript, including the lazily loaded scene (gzipped)                                     | 400 kB                                         | `npm run size:check`                           |
| Models, textures and fonts downloaded at start-up                                               | none                                           | design (ADR 3)                                 |
| Plain resume painted, fast connection                                                           | 1 s                                            | `npm run perf`                                 |
| Scene's first frame, fast connection                                                            | 2 s                                            | `npm run perf`                                 |
| Scene's first frame, slow connection (1.6 Mbps, 150 ms)                                         | 3 s                                            | a throttled load trace (`docs/performance.md`) |
| Longest main-thread task from the scene's code arriving to its first frame, processor 4× slower | 200 ms                                         | a throttled load trace (`docs/performance.md`) |
| Frame work, 95th percentile, any view, recent laptop                                            | 8 ms (60 fps needs 16.7 ms)                    | `npm run perf`                                 |
| Frame rate on a mid-range phone                                                                 | 30 fps or better, by lowering resolution first | not yet measured on a phone                    |
| Draw calls in any view, high and medium tiers (the scene is drawn twice, once for the wet road) | 280 or fewer                                   | `TIER=high npm run perf`, `TIER=medium`        |
| Draw calls in any view, low tier                                                                | 150 or fewer                                   | `TIER=low npm run perf`                        |
| Project screenshots loaded before a project's panel is open                                     | none                                           | `e2e/screenshots.spec.ts`                      |
