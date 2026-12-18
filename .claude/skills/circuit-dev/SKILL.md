---
name: circuit-dev
description: Run, check and preview the circuit 3D resume. Use before running any npm or npx command in this repo, before scene work, and when the preview misbehaves.
---

# Working on circuit

## Environment

Node 24+ must be on PATH.

## Shared know-how

Load the `web-stack` skill first (a user-level skill, kept outside this repository). It covers Node on PATH, lint, formatting, commit hooks, Vite, the preview pane and Playwright. Its `three.md` covers three.js and React Three Fiber. This file holds only what is particular to circuit.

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

The repo's `.claude/launch.json` defines `circuit-web` on port 5178 and `circuit-build` (port 4183) for the production build. Start them with the preview tool, never with Bash. If something is already listening on the port, open it by URL (`preview_start` with `url`).

Open a place directly by its link, for example `http://localhost:5178/#/projects/solar`.

For screenshots at exact sizes use Playwright's own browser: `ARGS="<out dir> <tag> <routes…>" node --input-type=module < dev/shots.mjs` from the repo root (run from stdin so `@playwright/test` resolves; an empty route is home). It shoots 1280 × 720, 375 × 812 and 812 × 375 at 2×.

## Where things are

- `docs/world.md`: the design. The map, every object, the controls, the look.
- `dev/specs.md`: every number. `dev/plan.md`: the steps.
- `src/content/`: resume text and pinned projects, copied unchanged from trail.
- `src/core/track.ts`: the circuit. `src/core/layout.ts`: every other position and the camera stations. `src/core/route.ts`: links. `src/core/car.ts`: the car's motion.
- Sibling projects to copy from: `../trail` (same content, most of the shell), `../solar` (performance, deploy) and `../elemental` (keyboard and stick input).

## Gotchas

- The Playwright preview server uses port 4179 (elemental 4173, soundscape 4175, solar 4176 and 4178, trail 4177). `npm run test:e2e` refuses to start while another `vite preview` of this folder is running.
- React Three Fiber sends `onClick` even after the pointer was dragged; it only reports the distance as `event.delta`. A clickable object must ignore clicks whose `delta` is above the click slop, or a drag opens what it started on. `opens(route)` in `src/scene/clickable.ts` does this.
- A hit box with `visible={false}` still receives clicks and hover: neither three's raycaster nor React Three Fiber skips invisible objects. Use `opens(route)` for anything that opens a place.
- Playwright's `mouse.wheel` waits for a frame, so on a loaded machine its events arrive far apart. A test that depends on event timing dispatches its events inside the page with a busy wait instead. Under parallel workers the software renderer can drop to about 5 frames a second, so a driving test asserts on distance and speed thresholds, never on exact positions.
- The context-loss test must not take the WebGL context before the renderer exists: open with `?perf` and wait for `data-frames` to be above 0 first.
- The renderer uses no tone mapping (`docs/world.md`, "Look"). Do not turn one on to fix a blown-out surface: lower the light. three's Neutral curve subtracts from dark colours and its filmic default darkens and reddens the scene.
- Points drawn with size attenuation have no upper size limit, so one near the camera becomes a large square. Clamp the size in a small shader, as the embers in `../trail/src/scene/Campfire.tsx` do.
- Heading sign: 0 faces +Z and grows toward +X, so the car's right at heading 0 is −X and steering right makes the heading smaller. Check the sign with a test before trusting it.
- `src/content/types.ts` keeps trail's comments about its own world on purpose: the content is compared with trail's by `content:diff`.
- `useFrame` with a positive priority takes over drawing from React Three Fiber (nothing renders unless you call `gl.render`). Order per-frame work with negative priorities: the `Driver` runs at −2, the chase camera at −1.
- Flat ground layers a centimetre or two apart z-fight when seen from far off. Keep the heights from the specs, and add `polygonOffset` to the higher layers' materials (`Ground.tsx` does).
- To read live per-frame state in the dev server from a script or the preview, import the module in the page: `await import('/src/state/carPose.ts')` gives the same instance the scene writes. With the production build, use the `?perf` overlay's `data-*` attributes instead.
- The scene is a lazy chunk: DOM code that needs the canvas wrapper (`#scene`) must render inside `Scene.tsx`, beside the `Canvas`, not in `App`, or it runs before the wrapper exists.
- `npx playwright test` builds and serves the production bundle itself unless a preview is already listening on 4179 (`reuseExistingServer`), so separate runs each test a fresh build.
- To look at something the chase camera never frames (a place from above, the car from the side), swap `<CameraDirector />` in `Scene.tsx` for a throwaway component that sets the camera in a `useFrame` at priority −1 (reading `carPose` to follow the car), shoot with Playwright, then restore `Scene.tsx` and delete the component before committing. `git status` afterwards should show neither.
- A child's `useFrame` subscribes before its parent's at the same priority. When a child must run after its parent's frame work (the `Car` after the `Driver`), give it a priority between the two (the `Car` uses −1.5).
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
- Anything the shell (`App.tsx` and what it imports statically) pulls from `core/layout.ts` or `core/track.ts` breaks the 75 KB shell ceiling. Interface code that needs the layout renders inside `Scene.tsx` or the overlay chunk; the stores in `src/state` carry what the shell needs (`zone.ts` holds the route, `commands.ts` the reset request).
- The garage is built in its own frame (`core/garage.ts`): x across, z from the back wall to the opening. The first view looks along world +X, so its right-hand side is local +X (world +Z).
- Stop the dev server (and any shots script) before `npm run test:e2e`: on the software renderer they fight for the CPU and the driving tests time out.
- After a change to `vite.config.ts` (or a dependency), a long-running dev server can serve a blank page: the console shows `504 (Outdated Optimize Dep)` and `src/main.tsx` imports deps with two different `?v=` hashes. Reloading does not fix it; restart the server.
- The project models in `src/scene/dioramas/` are trail's files with their own `build.ts` part builders, whose `merge` hands the parts to `mergeParts.ts` like the rest of the scene. Glow textures come from `glowTexture.ts`, shared and never disposed; do not make a new one per component. When copying more from trail, map its colour names (the list is in `dev/specs.md`, "Project models") and check that a blanket rename has not touched `createElement('canvas')`.
- **Most recent first** (`docs/world.md` has it in full): whatever is shown or focused by default is the most recent, most relevant experience. Laps run with time (lap 1 the first role, lap 7 the current one, ADR 10), and the visit opens at the last lap: use `LAP_ORDER`, `stopIndex` and `entryRoute` from `src/state/known.ts`, and never reorder `src/content` (it stays identical to trail's). A new default (a screen, a link, where something opens) must land on the current role; a list a reader scans puts it at the top.
- `CompileAhead` in `Scene.tsx` compiles every material once the scene mounts (`compileAsync`), which skips objects that are `visible={false}` at that moment. A new material on something hidden at start compiles on first draw and stalls a frame; check with a `shaderSource` wrapper in the page (count programs linked after the first frame).
- The lit look (`src/scene/Look.tsx`, on the high and medium tiers; `?tier=low` leaves it out) draws through a render target at a positive `useFrame` priority. It makes every unlit material's colour brighter once, by walking the scene, so the bloom finds the lamps: a new unlit material that is paint and not a lamp (a flag, a painted line) must carry a `map`, be additive, or set `userData.boosted = true` to be left alone. `?cam=x,y,z,tx,ty,tz` holds the camera at a pose. `dev/shot-lx.mjs` shoots on the GPU: `ARGS="<tag> <query or -> <route…>"`, `SIZES=desktop` for one size.
- three's bloom pass picks bright pixels by luminance, which passes over saturated pink and teal. `Look.tsx` swaps that line of its shader for the strongest channel; if a three upgrade renames `luminance( texel.xyz )`, the swap silently stops and coloured lamps stop glowing.
- The wet tarmac (`src/scene/Wet.tsx`, on the high and medium tiers; `?tier=low` leaves it dry) draws the whole scene a second time from under the ground, at `useFrame` priority 0.5, before `Look.tsx` at 1. Anything new is mirrored without doing anything. A flat thing lying on the ground must stay single-sided, so the mirror pass, looking up from below, does not draw it.
- The lit look's grass (`src/scene/grassMaterial.ts`, `GRASS_LOOK`) patches three's Lambert shader with `onBeforeCompile`; the `flat` tier (`?tier=low`) gives the flat green. `node --input-type=module < dev/grass-cost.mjs` times it on and off, turn about (`SIZE=2560x1440` makes the GPU the limit). There `gl.finish` frame work stays near 1 ms even when the GPU is the limit: read the frames drawn in the window as well.
- On the lit tiers the `?perf` overlay's draw calls read 1: it counts the last pass only. Count and time a frame with a wrapper on the GL draw functions instead: `Q="tier=high|tier=low" node --input-type=module < dev/lx-cost.mjs` (dev server running) prints draw calls and frame work at the grid and in the garage.
- The landing is the bare address, and on the lit tiers it has the lamps and the wet tarmac. It plays the opening show of `core/overture.ts` once. `?show=<seconds>` holds the show at a moment, so `dev/shot-lx.mjs` can shoot it: `ARGS="<tag> show=3.2 home"`. Anything the show lights reads `show` from `state/overture.ts` inside `useShow` (`scene/useShow.ts`), and dims through instance colours, vertex colours or a uniform: `Look.tsx` multiplies unlit `material.color` once, some time after mount, so code that resets a material's colour undoes it. A material with a `map` or additive blending is never multiplied, so its `color` is free to dim with (`lift` and `dimColours` in `scene/dim.ts`). `dev/lx8-check.mjs` checks skip, reduced motion, a deep link and the keys against the dev server.
- After an edit, the dev server serves a changed module under a `?t=` address, so `await import('/src/state/overture.ts')` gives a fresh copy the scene never writes. Import the address the page loaded: `performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/state/overture.ts'))` (`dev/lx9b-check.mjs` does). `?preview=<space>` points at a destination on the title card from the start.
- `?show=<s>` keeps the show's clock running, so the camera stays on the show's path even after a route change: shoot a move off the landing without it, skipping the show with a `wheel` event. `dev/shot-move.mjs` does, for each destination and back at three sizes. A view transition waits a whole frame before it starts, so in the hidden preview pane (about one frame a second) it lags by a second: judge its timing from Playwright shots, not the pane.
- To check a commit while another session has unfinished work in this folder, test a clean copy: `git worktree add --detach <dir> <commit>`, link this folder's `node_modules` into it, and change 4179 to another port in that copy's `playwright.config.ts`. Left at 4179, `reuseExistingServer` attaches to the other session's preview, which tests its tree and can vanish mid-run. Remove the worktree afterwards.
- A release (ADR 9): the `github-pages` environment lets `main` and `v*` tags deploy. The commit-msg hook also checks a merge's message, so give `git merge` a conventional one with `-m`.
- `ARGS="dev/shots <tag>" node --input-type=module < dev/shot-drive.mjs` drives one lap with the test driver and shoots the chase camera at twelve points (`SIZE=375x812` for a phone); `dev/sheet.mjs` lays them out. `ROUTES="drive career projects contact" Q=tier=high dev/lx-cost.mjs` times those views. `nearestOnTrack` needs its `out` object.
- The wet ground adds light, so overlapping wet shapes would show twice as bright: `Wet.tsx` marks the stencil buffer of `Look.tsx`'s target and draws each pixel once. Anything else additive laid flat on overlapping ground needs the same.
- To show that a change left the landing alone, hold the show and compare: `ARGS="<tag>-before show=6.5 home" dev/shot-lx.mjs` before the edit (also at 0.8 and 3.2), the same with `-after` afterwards, then `ARGS="<before.png> <after.png>" node --input-type=module < dev/shot-diff.mjs`. Two runs of the same code differ in 0.05 to 0.4% of pixels (motes, flags, the crowd); a change to the sky or the road shows as far more.
- Bearings in the sky (`core/sky.ts`) run from −Z (the name sign, north) toward +X (east); the tower is at −X (west). From the lap, though, the tower is seen against the south sky: the run down to it looks south-south-west. The chase camera shows only about the lowest 20° of sky, so a sky feature for the drive must sit low. Nothing but the afterglow may come within `NORTH_CLEAR_DEG` of north, or the landing's frames change; the moon is in the landing's last frame.
- The edge light and the lit kerbs (`ROAD` in `core/look.ts`) wait for `hasMoved()`: a shot of them needs an input first (`dev/shot-drive.mjs` gives one).
- `#/drive` opened directly starts the car in the garage. To see the grid through the chase camera, open `/#/`, send a `wheel` event to skip the show and press `1`. A key tapped on the landing sets `hasMoved` while the landing's camera is still up, so something that must stay out of the landing's frame follows the route (`currentRoute().space === 'landing'`), not `hasMoved`: the gate does (`scene/Gates.tsx`).
- A phone's frame is narrow: `sightline` gives a work across the road 1.5 s on `PHONE_VIEW` only where about 60 m of straight leads up to it (0 to 0.2, 0.49 to 0.62 and 0.98 to 1 of the lap), and on a bend a portal's leg counts as standing in front of the road. Scan a stretch with `sightline` before choosing a spot. The test judges the work's whole rectangle, so also shoot the approach on a phone: what matters (a year on a lintel) can be under the interface or above the frame while the rectangle passes.
- To see what the chase camera shows at exact places on the lap without driving, hold its own pose: `chaseCameraAt(along, aspect)` in `core/sightline.ts` gives it, and `?cam=…` holds it. `ARGS="<tag> <from> <to> <stepMetres>" node --input-type=module < dev/shot-monogram.mjs` shoots a stretch that way at three sizes and lays out a sheet for each (the car is not in these shots). `dev/shot-drive.mjs` takes `TARGETS=0.04,0.34,…` for other points of a driven lap.
- `core/glyphs.ts` imports `core/layout.ts`, so `layout.ts` may take only types from `core/anamorph.ts` (which imports the glyphs), or the modules load in a circle.
- The commit hook's size check builds the folder as it stands, another session's unfinished work included, so a change that fits on its own can be refused. Read the exact figure in a clean copy (`git worktree add --detach <dir> HEAD`, link `node_modules`, copy the changed files in, `node scripts/size-check.mjs`). If the change must wait, commit it there on a branch of its own and restore the files here, so the folder does not fail the other session's hook.
- The jump is a height over a flat world (`core/jump.ts`, `sim.jump`): nothing in `core/car.ts` knows it. In the air the simulation steps with no input and puts the heading's cause (the wheel) and the speed back afterwards (`stepInAir`). A new thing that should lift with the car goes inside the `lift` group of `Car.tsx`; one that stays on the ground (the shadow) outside it, at `carPose.ground`.

- Vite stamps a module it has hot-updated with `?t=<time>`, so a dev script that imports `/src/state/*.ts` in the page (`await import('/src/state/works.ts')`) gets a second module instance, not the scene's, unless it imports that exact stamped URL. If a store you set has no effect, read the stamped URL from the page's loaded scripts. `dev/shot-pulse.mjs` does this.
