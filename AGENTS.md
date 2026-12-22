circuit is an interactive 3D resume for the browser: a small cartoon race circuit at blue hour that the visitor drives round in a generic open-wheel car. The career timeline is a garage beside the main straight, six selected projects are bays in the paddock, and contact details are at the control tower. Built with Vite, React 19, TypeScript 7 and three.js through React Three Fiber. `docs/world.md` is the design; read it before any scene work.

## Library APIs

three.js and React Three Fiber change quickly. Do not code from memory: read the installed package's types in `node_modules` first, then the docs for the installed version.

## Rules

- Use npm. Node 24+.
- `src/content` is the only place resume text lives. The scene and the plain resume both read it; never type resume text into a component. The content is copied unchanged from `../trail/src/content` (ADR 6): do not edit it here without making the same edit there.
- `src/core` is pure TypeScript: no React, three or DOM imports. The track, positions, camera stations, the car's motion, links, colours and maths go there and are unit-tested.
- A number that places something in the world belongs in `src/core/layout.ts` or `src/core/track.ts`, not in a component. The sizes of an object's own parts are in `dev/specs.md`.
- The address says which place is open (`src/core/route.ts`); `#/` is driving. Controls change the route; the car, camera and panels follow it. While driving, the simulation moves the car and the chase camera moves the view, except in the guided lap, the landing's idle view and the first jump's replay (ADR 19), which `src/state/tour.ts` holds.
- The car's motion is our own arcade model in `src/core/car.ts`, stepped at a fixed 120 Hz (ADR 5). No physics engine.
- Per-frame code lives in `useFrame`, mutates refs and reused objects, and never calls `setState`.
- No new runtime dependency without an ADR. No drei, no post-processing library, no physics engine, no state library, no model or texture downloads at start-up (ADR 3).
- Colours come from `src/core/palette.ts`.
- No branding from the real sport: no series, team, circuit or sponsor names or marks, and the words "Formula 1", "F1" and "Grand Prix" appear nowhere in `src` or `docs`. The visitor's own name, monogram and skills take their place.
- All visible text is plain, professional and neutral. The racing theme is in the visuals only: no racing slang, no jokes, no alcohol or tobacco marks.
- Anything longer than a short label is DOM text over the canvas, not text drawn in the scene.
- The app makes no runtime API calls. The facts about the projects are fetched by a script and committed.
- Every data source goes in `docs/data-sources.md`, every dependency in `docs/dependencies.md`, every bundled asset in `THIRD_PARTY_NOTICES.md`.
- `README.md` is the front page, for visitors and users only: what the project is, what it does, how to use and run it, data credits, known limits in a user's words, docs links, licence. Checks, tests, CI, release steps, upkeep scripts, debug flags, repository layout, and anything about agents, plans or how something was verified go in `docs/development.md`, never in the README. `docs:check` enforces it: fix the README, do not loosen the check.
- `../trail`, `../solar` and `../elemental` (checked out beside this repository) are sibling projects on the same stack. When a step says "copy from trail", copy the file and its test and adapt them; do not rewrite from memory.
