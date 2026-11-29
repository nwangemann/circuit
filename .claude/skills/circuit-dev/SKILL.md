---
name: circuit-dev
description: Run, check and preview the circuit 3D resume. Use before running any npm or npx command in this repo, before scene work, and when the preview misbehaves.
---

# Working on circuit

## Environment

Node 24+ must be on PATH. If `node` is not found, add your Node install's `bin` folder to PATH first. On this machine that is `~/.local/node/bin` (agent shells don't load it): prefix commands with `export PATH=~/.local/node/bin:$PATH &&`. `git commit` runs the checks in a hook, so it needs the same prefix.

## Commands

- `npm run dev`: dev server at http://localhost:5173.
- `npm run check`: types, lint, formatting, unit tests, docs and the size check. Required before finishing.
- `npm run size:check`: builds and fails when the gzipped JavaScript passes the ceilings at the top of `scripts/size-check.mjs`; prints each package's share. Raise a ceiling only on purpose, in the change that needs it, and update `docs/standards.md` with it.
- `npm run test:e2e`: builds, serves on port 4179 and runs the Playwright tests.
- `npm run perf`: load and frame measurements on the GPU (`e2e/perf`, about 2.5 minutes); update `docs/performance.md` with what it prints.
- `npx prettier --write <files>`: fixes formatting failures.
- `npm run content:diff`: compares `src/content` with `../trail/src/content`. No output means they match. By hand, before a release.
- `GITHUB_TOKEN=$(gh auth token) npm run pinned`: refreshes `src/content/pinned.json`. Only when asked.

## Preview pane

The workspace `.claude/launch.json` (in `/Users/nate/Code`) defines `circuit-web` on port 5178. The preview tool looks for `.claude/launch.json` in this repo, not the workspace's, so `preview_start` by name fails from here:

- If something is already listening on 5178, open it by URL (`preview_start` with `url`).
- Otherwise start the dev server from Bash in the background (`npx vite --port 5178 --strictPort`), open it by URL, and stop it when done.

Open a place directly by its link, for example `http://localhost:5178/#/projects/solar`.

For screenshots at exact sizes use Playwright's own browser: `ARGS="<out dir> <tag> <routes…>" node --input-type=module < dev/shots.mjs` from the repo root (run from stdin so `@playwright/test` resolves; an empty route is home). It shoots 1280 × 720, 375 × 812 and 812 × 375 at 2×. (`dev/shots.mjs` arrives with the shell step.)

## Where things are

- `docs/world.md`: the design. The map, every object, the controls, the look.
- `dev/specs.md`: every number. `dev/plan.md`: the steps.
- `src/content/`: resume text and pinned projects, copied unchanged from trail.
- `src/core/track.ts`: the circuit. `src/core/layout.ts`: every other position and the camera stations. `src/core/route.ts`: links. `src/core/car.ts`: the car's motion.
- Sibling projects to copy from: `../trail` (same content, most of the shell), `../solar` (performance, deploy) and `../elemental` (keyboard and stick input).

## Gotchas

- Imports use explicit `.ts` / `.tsx` extensions, because scripts run with Node 24's built-in TypeScript support.
- oxlint prefers `toSorted()` / `toReversed()` over `sort()` / `reverse()`, and wants helper functions that capture nothing moved to module scope.
- oxlint's React `immutability` rule rejects assigning a field of a `useMemo` object inside `useFrame`. Mutate through a function call instead (`vec.set(…)`, `update(state, …)`).
- Only the three.js classes in use are registered with React Three Fiber (`src/scene/threeCatalogue.ts`, checked by `scripts/three-catalogue.test.ts`), which keeps three.js tree-shaken. A new lowercase JSX element (`<ringGeometry>`) needs its class added there or the production build breaks.
- Tests under `src` are type-checked without Node types. A test that reads a file lives in `scripts/` (as `scripts/favicon.test.ts` does).
- The embedded preview pane renders at about 30 Hz, and a hidden pane at a few frames a second with blank screenshots. The adaptive resolution governor cannot tell that from a slow GPU: add `?quality=off` when judging sharpness or timing.
- After deleting or renaming a scene module, Vite's hot reload can keep a stale page: reload in full.
- The Playwright preview server uses port 4179 (elemental 4173, soundscape 4175, solar 4176 and 4178, trail 4177). `npm run test:e2e` refuses to start while another `vite preview` of this folder is running.
- Prettier realigns markdown tables. Find a table row by its first cell when editing it with a script, then run Prettier. `docs:check` fails when a package is installed but not in `docs/dependencies.md`, or the reverse.
- Before editing, check that no other session is working in this checkout (`git status` showing files you didn't touch is the sign).
- React Three Fiber sends `onClick` even after the pointer was dragged; it only reports the distance as `event.delta`. A clickable object must ignore clicks whose `delta` is above the click slop, or a drag opens what it started on. `opens(route)` in `src/scene/clickable.ts` does this.
- A hit box with `visible={false}` still receives clicks and hover: neither three's raycaster nor React Three Fiber skips invisible objects. Use `opens(route)` for anything that opens a place.
- `e2e/` is type-checked without the DOM library, so `document` inside `page.evaluate` fails the build (and with it `npm run test:e2e`, as "webServer was not able to start"). Use locators and their assertions instead (`toHaveCSS`, `getAttribute`).
- Playwright's `mouse.wheel` waits for a frame, so on a loaded machine its events arrive far apart. A test that depends on event timing dispatches its events inside the page with a busy wait instead. Under parallel workers the software renderer can drop to about 5 frames a second, so a driving test asserts on distance and speed thresholds, never on exact positions.
- The context-loss test must not take the WebGL context before the renderer exists: open with `?perf` and wait for `data-frames` to be above 0 first.
- The renderer uses no tone mapping (`docs/world.md`, "Look"). Do not turn one on to fix a blown-out surface: lower the light. three's Neutral curve subtracts from dark colours and its filmic default darkens and reddens the scene.
- Light arithmetic, for tuning by numbers before looking: a Lambert surface shows albedo × light colour × intensity ÷ π (hemisphere and ambient), and for a point light albedo × colour × intensity ÷ distance^decay ÷ π × the cosine of the angle. All in linear colour, so convert the palette's hex first.
- A custom `shaderMaterial` must end its fragment shader with `#include <colorspace_fragment>`, or its colours come out too dark. Pass its parameters as `args={[params]}` from a `useMemo(() => make(), [])`: oxlint rejects `useMemo(make, [])`.
- Points drawn with size attenuation have no upper size limit, so one near the camera becomes a large square. Clamp the size in a small shader, as the embers in `../trail/src/scene/Campfire.tsx` do.
- Heading sign: 0 faces +Z and grows toward +X, so the car's right at heading 0 is −X and steering right makes the heading smaller. Check the sign with a test before trusting it.
- `src/content/types.ts` keeps trail's comments about its own world on purpose: the content is compared with trail's by `content:diff`.
- Agent shells here are zsh: `$var` holding several words is one argument. Write `${=var}` to split it.
- `useFrame` with a positive priority takes over drawing from React Three Fiber (nothing renders unless you call `gl.render`). Order per-frame work with negative priorities: the `Driver` runs at −2, the chase camera at −1.
- Flat ground layers a centimetre or two apart z-fight when seen from far off. Keep the heights from the specs, and add `polygonOffset` to the higher layers' materials (`Ground.tsx` does).
- To read live per-frame state in the dev server from a script or the preview, import the module in the page: `await import('/src/state/carPose.ts')` gives the same instance the scene writes. With the production build, use the `?perf` overlay's `data-*` attributes instead.
- The scene is a lazy chunk: DOM code that needs the canvas wrapper (`#scene`) must render inside `Scene.tsx`, beside the `Canvas`, not in `App`, or it runs before the wrapper exists.
- `npx playwright test` builds and serves the production bundle itself unless a preview is already listening on 4179 (`reuseExistingServer`), so separate runs each test a fresh build.
- Never run `vitest --root /`: it crawls the whole disk. Put a probe test under `src/` for the moment, or log from an existing test.
- To look at something the chase camera never frames (a place from above, the car from the side), swap `<CameraDirector />` in `Scene.tsx` for a throwaway component that sets the camera in a `useFrame` at priority −1 (reading `carPose` to follow the car), shoot with Playwright, then restore `Scene.tsx` and delete the component before committing. `git status` afterwards should show neither.
- A child's `useFrame` subscribes before its parent's at the same priority. When a child must run after its parent's frame work (the `Car` after the `Driver`), give it a priority between the two (the `Car` uses −1.5).
- `vitest run` hides `console.log` from passing tests unless you add `--silent=false --reporter=verbose`.
- To drive the car from a script, steer by feedback: read `carPose` each loop, hold left or right toward the bearing of a waypoint, and hold the throttle only while the car points within about 0.35 rad of it, or it overshoots and circles. Line up from about 30 m out before driving square into something. `dev/smoke-drive.mjs` does this for the garage wall and the east tyre wall.
- Points against a wall: a sprite is depth-tested at its centre, so a wall cuts a puff touching it into streaks. Pull the depth toward the camera by its radius in the vertex shader (`ContactSmoke.tsx` does).
- To look round the lap without driving, make the throwaway camera read `?at=<fraction>` and stand behind `poseAt(at · trackLength)`, then shoot several fractions. To view many shots at once, lay them out in a Playwright page as base64 `data:` images and screenshot that (a blank page cannot load `file://` images, and this machine has neither Pillow nor ImageMagick).
- Something tall over the track near the grid (the gantry) can hide the name sign from the chase camera, most on a phone, where the camera is higher. Check the grid view at all three sizes after adding anything there.
- A station must change by reference, not every frame: `stepDirector` (through the rig) starts a new move when it is handed a different `Station` object. `CameraDirector` memoises the station on the route, the window's size and the moved flag; do not build one inside `useFrame`.
- Look at a station at all three sizes (`dev/shots.mjs`) and wait for it to settle (about 3 s after a route change, longer after a swing from the far side of the car) before judging the framing. If a station fails a layout test, change its numbers in `stationFor`, or move a prop, never the rig or the director.
- `dev/sheets.sh <tag>` lays the shots of one tag out in one image per size; `dev/shot-leave.mjs` shoots the swing from a route to the chase camera, and `dev/shot-zone.mjs` the place button.
- The commit hook runs `npm run check`, not the browser tests. Run `npm run test:e2e` before committing anything that touches the scene, the interface or `e2e/`.
- In a browser test, a key pressed before the scene is drawing is lost (the hooks are not listening yet). Open with `?perf` and wait for `data-frames` to be above 0 first. With `?perf` the page has two elements with the status role (the overlay's `<output>` and the status line): select the status line with `p[role=status]`.
- A browser test that drives by feedback reads `data-x` only twice a second: hold a key until a threshold, then nudge in short taps, and mark the test `test.slow()`.
- Anything the shell (`App.tsx` and what it imports statically) pulls from `core/layout.ts` or `core/track.ts` breaks the 75 KB shell ceiling. Interface code that needs the layout renders inside `Scene.tsx` (or, from step 4.1, the overlay chunk); the stores in `src/state` carry what the shell needs (`zone.ts` holds the route, `commands.ts` the reset request).
- The garage is built in its own frame (`core/garage.ts`): x across, z from the back wall to the opening. The first view looks along world +X, so its right-hand side is local +X (world +Z).
- Stop the dev server (and any shots script) before `npm run test:e2e`: on the software renderer they fight for the CPU and the driving tests time out.
- The project models in `src/scene/dioramas/` are trail's files with their own `build.ts` part builders, whose `merge` hands the parts to `mergeParts.ts` like the rest of the scene. Glow textures come from `glowTexture.ts`, shared and never disposed; do not make a new one per component. When copying more from trail, map its colour names (the list is in `dev/specs.md`, "Project models") and check that a blanket rename has not touched `createElement('canvas')`.
- **Most recent first** (the person's rule, 2026-11-28; `docs/world.md` has it in full): whatever is shown or focused by default is the most recent, most relevant experience. The career is visited from the current role back in time: use `VISIT_ORDER`, `stopIndex` and `entryRoute` from `src/state/known.ts` in the interface and the scene, never `CAREER`'s own order, and never reorder `src/content` (it stays identical to trail's). A new default (a screen, a board, a list, a link) must lead with the current role.
- Commit subjects must be lower case after the type (`feat: career first…`): commitlint rejects sentence case, and the hook runs `npm run check` before it does, so a rejected commit costs a full check.
- `CompileAhead` in `Scene.tsx` compiles every material once the scene mounts (`compileAsync`), which skips objects that are `visible={false}` at that moment. A new material on something hidden at start compiles on first draw and stalls a frame; check with a `shaderSource` wrapper in the page (count programs linked after the first frame).
- To rank the scene's meshes by triangles in the dev server: in the page, `import()` the `@react-three_fiber` dep module (its URL is in `performance.getEntriesByType('resource')`), take `[..._roots.values()][0].store.getState().scene`, and traverse it (instanced meshes: triangles × `count`).
- To see what the app's own code costs in the bundle by source file, build with `--sourcemap` into the scratchpad and split each chunk with `source-map-js` (installed with Vite); `npm run size:check` only splits by package.
