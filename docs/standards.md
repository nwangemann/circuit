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

`npm run size:check` (part of `npm run check`) builds the app and fails when the gzipped JavaScript passes a ceiling set just above today's sizes: 72 KB to paint the resume (ceiling 75) and 305 KB in all, or 321 KB with the optional lit look and landing (`?look`, `?landing`: bloom, a tone curve, wet tarmac and an opening show, in a chunk of its own that loads only when asked for); the ceiling for all of it is 350, raised from 330 to leave room while the features of the lit look are tried out; an optimisation pass brings it back down once they are settled. A ceiling is raised on purpose, in the change that needs it, and never past the budget below. The script also prints where the bytes go: three.js is 134 KB, React and React DOM 67 KB, React Three Fiber 51 KB and this project's own code 48 KB.

| What                                                        | Budget                                         | Checked by                  |
| ----------------------------------------------------------- | ---------------------------------------------- | --------------------------- |
| JavaScript needed to paint the plain resume (gzipped)       | 80 kB                                          | `npm run size:check`        |
| All JavaScript, including the lazily loaded scene (gzipped) | 350 kB                                         | `npm run size:check`        |
| Models, textures and fonts downloaded at start-up           | none                                           | design (ADR 3)              |
| Plain resume painted, fast connection                       | 1 s                                            | `npm run perf`              |
| Scene's first frame, fast connection                        | 2 s                                            | `npm run perf`              |
| Frame work, 95th percentile, any view, recent laptop        | 8 ms (60 fps needs 16.7 ms)                    | `npm run perf`              |
| Frame rate on a mid-range phone                             | 30 fps or better, by lowering resolution first | not yet measured on a phone |
| Draw calls in any view                                      | 150 or fewer                                   | `npm run perf`              |
| Project screenshots loaded before a project's panel is open | none                                           | `e2e/screenshots.spec.ts`   |
