# Architecture

The project is at its scaffold: the content, the tooling and the decisions are in place, and the scene is not built yet. This page describes the structure the code follows and lists the modules that exist now. A module is added here in the same change that adds it.

## Layers

Each layer imports only from the layers above it in this list. The one exception is types: `src/core` may import a type from `src/content` (`import type`), since that adds no code.

- `src/content`: the resume as typed data, and the pinned projects. No logic beyond formatting dates and joining the pinned list with display details. Copied unchanged from the sibling project trail (ADR 6).
- `src/core`: pure TypeScript. Links, the track, world layout, the car's motion, camera stations, colours and maths. No React, three or DOM, so everything here runs and is unit-tested in Node.
- `src/state`: small external stores read with `useSyncExternalStore`, and one plain mutable object for the car's pose, which per-frame code reads without React.
- `src/scene`: React Three Fiber components, loaded as their own chunk. They read positions from `core/layout.ts` and `core/track.ts` and content from `src/content`; they hold no resume text and no layout numbers of their own.
- `src/ui`: the DOM interface: the plain resume, and the controls and panels over the scene.
- `src/App.tsx`: chooses between the plain resume and the scene with its interface.
- `scripts`: Node scripts run by hand, by the build or in CI, such as the pinned-projects refresh.

## How a move works

There are two modes, and the address decides which (ADR 4).

**Driving (`#/`).**

1. Keys or the touch stick set a throttle and a steering value, each from −1 to 1.
2. Each frame, the simulation advances in fixed steps of 1/120 s (`core/sim.ts`, `core/car.ts`) and writes the car's pose, interpolated between the last two steps.
3. The chase camera follows that pose. Nothing else moves the car or the view.
4. When the car stops in a place's painted box, or the visitor presses the button that names the place, the address changes to that place.

**Visiting (any other address).**

1. A control (dock link, key, click in the scene, browser Back, or parking as above) changes the address, for example to `#/career/hovrtek`.
2. The route store parses it with `parseRoute`, rewrites it to its canonical spelling if needed, and notifies its subscribers.
3. The car is put in that place's box (it glides if near, and is placed if far), the camera moves to the route's station, the panel for the route shows, and the status line announces the place.

A link, a key press, a click and parking all change the same address, so they always end in the same place.

## When the scene cannot draw

- **No WebGL, or a failure at start-up:** the plain resume is shown instead.
- **The context is lost later** (a GPU reset, too many contexts): the scene stays mounted but hidden, its frame loop stops, and the plain resume shows. When the browser restores the context, the scene comes back.
- **The page is hidden** (another tab, a minimised window): the frame loop stops, and nothing is drawn until the page shows again.

## Content modules

- `content/types.ts`: the shapes: `Profile`, `CareerStop`, `Milestone`, `SkillGroup`, `PinnedRepo`, `Project`.
- `content/resume.ts`: `PROFILE`, `CAREER` (seven stops, oldest first) and `SKILLS`, plus `formatMonth` and `formatRange`.
- `content/pinned.json`: the pinned repositories, written by `npm run pinned`.
- `content/projects.ts`: `PROJECTS`: the pinned list joined with a display title, tags and which model each bay shows. An unknown repository gets the generic model.

## Core modules

- `monogram.ts`: `initials(name)`, the letters of the monogram on the car, the garage and the favicon.
- `pinned.ts`: the GraphQL query for pinned repositories and `parsePinned`, which validates the answer.

Still to come, in the order they are built: the link scheme (`route.ts`), the track (`track.ts`), the car and its fixed-step simulation (`car.ts`, `sim.ts`), the layout and camera stations (`layout.ts`), the chase camera (`chase.ts`) and the palette (`palette.ts`).

## State, scene and interface modules

None yet. `src/App.tsx` shows the name and title from `PROFILE`.

## Scripts

- `scripts/fetch-pinned.ts`: `npm run pinned`. Fetches the pinned repositories and writes `src/content/pinned.json`.
- `scripts/docs-check.mjs`: `npm run docs:check`. Fails when a package is installed but not listed in `docs/dependencies.md`, or the reverse.

## Testing

- Unit tests (`*.test.ts` next to the code) cover `src/core` and `src/content`. The content tests check the data itself: ids are link-safe and unique, stops are in date order, no stop steps backward, and no email address, phone number, or traffic or revenue figure is present.
- `scripts/favicon.test.ts` checks that the favicon shows the monogram's letters.
- Browser tests (`npm run test:e2e`) build the app, serve it with `vite preview` and run in headless Chromium. `e2e/smoke.spec.ts`: the page loads and shows the name as a heading.
