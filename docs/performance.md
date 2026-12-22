# Performance

Measured numbers for the production build, and how to take them again. The budgets are in `docs/standards.md`.

## How to measure

- `npm run perf` builds the app, serves it with `vite preview` and runs `e2e/perf/perf.spec.ts` in Chromium on the GPU, one test at a time, at twice the CSS resolution (a laptop's Retina screen) with the adaptive resolution pinned (`?quality=off`). It is not part of `npm run test:e2e`: run it before and after any change that could cost load or frame time.
- **Load** is taken three times with the cache off, on a "fast connection" (20 Mbps down, 40 ms round trip) and on Lighthouse's slow mobile profile (1.6 Mbps, 150 ms). Two moments are read: the resume painted (first contentful paint; the resume is in the HTML, ADR 7) and the scene drawn (the mark `circuit:scene-drawn`, two frames after the renderer is ready, which is when the resume gives way to the scene).
- **Frame work** is the time one frame takes from the start of its callback to the end of the GPU's work (`gl.finish`), so it is the cost of a frame, not the display's refresh interval. Only frames that drew are counted, and draw calls are counted at the WebGL calls themselves.
- **The driven lap** is driven inside the page with key events: a small follower steers toward a point 15 m ahead on the center line, as a visitor's keys would, for one whole lap from the garage. With `?perf` the page exposes the car's live pose (`window.circuitCar`) for it.
- **The landing at 15 s** opens the bare address, waits 15 s (the opening show has ended and the AI cars are on the main straight in view) and times the next 2 s.
- `QUERY=<query>` adds a test hook to every address the spec opens, as `TIER` does. `CARS=on` measures with the four AI cars, which an automated browser otherwise leaves out. `-g "driven lap|on the landing"` runs only those two tests. The draw calls are held to the budget of the tier the page draws, which the scene states in `data-tier`, whether `TIER`, `QUERY` or the machine chose it.
- `npm run size:check` reports the gzipped JavaScript and where it goes by package.
- In the browser, `?perf` shows draw calls, triangles, frame interval and the pixel ratio over the scene, and writes them, with the geometries and textures the renderer holds, onto the overlay's `data-*` attributes.

## Results

Taken on 2026-11-28 on an Apple M1 Pro laptop, 1280 × 720 CSS pixels at 2×, with every feature of the site in place. On this machine a view's frame work can sit near 1 ms in one run and near 3 ms in another, which points at the browser's own scheduling and not the scene; read single figures as within that range.

### Load

| Connection      | Resume painted | Scene drawn | Budget        |
| --------------- | -------------- | ----------- | ------------- |
| Fast (20 Mbps)  | 0.12 s         | 0.59 s      | 1 s and 2 s   |
| Slow (1.6 Mbps) | 0.40 s         | 2.27 s      | reported only |

The first load of a fresh browser also starts its GPU process, which can add more than a second to that one run. On the slow connection the scene's chunk (three.js) is what the two seconds are spent on; the resume is readable throughout.

### Load, by stage

Taken on 2026-12-21 at version 0.6.2, on the same machine, 1280 × 720 at 2×, cache off, the median of three runs, in seconds from the start of navigation. The page marks each stage of the scene's start (`performance.mark('circuit:<stage>')`, `src/state/stages.ts`): `scene-chunk` when the scene's code has run, `canvas` when the renderer exists, `mounted` when the whole scene is in place, `scene-drawn` two frames later, `compiled` when the shaders compiled ahead are ready, `look` when the lit look is in place, and `show` when the opening show starts. The slower processors are the browser's own throttle (4× and 6×), standing in for a mid-range and a low-end phone.

| Profile                         | Resume painted | Scene's code arrived | Code run | Renderer | First frames | Lit look | Show starts |
| ------------------------------- | -------------- | -------------------- | -------- | -------- | ------------ | -------- | ----------- |
| Fast (20 Mbps, 40 ms)           | 0.14           | 0.30                 | 0.36     | 0.59     | 0.73         | 0.89     | 1.53        |
| Slow (1.6 Mbps, 150 ms)         | 0.41           | 2.32                 | 2.39     | 2.52     | 2.65         | 2.81     | 3.46        |
| Slow, processor 4× slower       | 0.47           | 2.38                 | 2.63     | 3.00     | 3.48         | 3.85     | 4.28        |
| Fast, processor 6× slower       | 0.26           | 0.47                 | 0.85     | 1.37     | 2.04         | 2.48     | 2.84        |
| Slow, second visit (cache warm) | 0.34           | from cache           | 0.57     | 0.75     | 0.86         | 1.05     | 1.66        |

On a slow connection the wait is the download: the scene's code is 1.6 of the 2.65 s. On a slow processor it is the main thread: between the code arriving and the first frames there are three long tasks (running the code, building the scene, the first draw: 0.25, 0.45 and 0.30 s at 4×), and a fourth of 0.29 s, the lit look, after the first frames. A second visit revalidates each file with the host and downloads nothing.

After the changes of 2026-12-21, the same run:

| Profile                   | Resume painted   | First frames     | Show starts      | Long tasks from the scene's code arriving            |
| ------------------------- | ---------------- | ---------------- | ---------------- | ---------------------------------------------------- |
| Fast                      | 0.09 (from 0.14) | 0.56 (from 0.73) | 1.37 (from 1.53) | 0.11 (from 0.06, 0.13, 0.08, 0.14)                   |
| Slow                      | 0.21 (from 0.41) | 2.53 (from 2.65) | 3.33 (from 3.46) | 0.12 (from 0.06, 0.12, 0.08, 0.13)                   |
| Slow, processor 4× slower | 0.29 (from 0.47) | 3.22 (from 3.48) | 4.03 (from 4.28) | 0.15, 0.42, 0.14, 0.12 (from 0.25, 0.45, 0.30, 0.29) |
| Fast, processor 6× slower | 0.25             | 1.87 (from 2.04) | 2.68 (from 2.84) | 0.23, 0.61, 0.22, 0.18 (from 0.37, 0.63, 0.42, 0.34) |
| Slow, second visit        | 0.18 (from 0.34) | 0.61 (from 0.86) | 1.42 (from 1.66) | 0.08                                                 |

What changed:

- **The stylesheet is in the page**, so the resume paints when the HTML arrives.
- **The scene's chunks are asked for by the script in the head**, beside the page's own script, not after it has run.
- **The chunks are shown as they arrive, without `Suspense`**: React holds back a suspended part for up to 0.3 s after a fallback, longer than the download on a fast connection.
- **The first frame waits for the shaders, and they are the right ones.** The scene draws nothing until `compileAsync` has finished, so the graphics driver compiles in parallel while the page stays free. On the lit tiers the scene is drawn into a target, for which three.js builds a different program than for the canvas: the programs compiled ahead had been the canvas's, and every one was compiled again, with the page stopped, in the first frames (0.13 s on this machine; the stall recorded below at the fourteenth frame). They are now compiled for a target.
- **The first frame waits for the lit look**, which before could arrive after the scene was on screen.
- **Outside development three.js does not ask the driver for each program's log.**
- **The line the AI cars drive is worked out when the page is idle** (20 ms that had run as the scene's code loaded), and the graphics chip's name is read once, not from a second context.

No long task now falls after the first frames, where the hand-over's fade and the show's start are. The largest left, 0.42 s at 4×, is React building the whole scene in one go.

That task is now split. The scene is built in six steps before its first frame, each a task of its own: at 4× the longest falls from about 0.42 s to 0.15 s, with the first frames no later (0.89 s after the scene's code, from 0.88); at 6× from about 0.6 s to 0.24 s. With no slowdown no task passes 50 ms, and the first frames come 11 ms later. The picture is the same: six views shot before and after differ in under 0.1% of pixels, the level of two runs of the same code.

The scene's chunk was 251 KB gzipped, of which three.js was 108 and React Three Fiber 51; this project's code in it is 73 KB over about 150 files, none above 3.1 KB, and what the first frame does not need comes to about 17 KB, so the chunk was not split further. About 30 KB of three.js's share was shader text, most of it for materials and features the scene never draws with; the build now leaves that out ("Size" below), and the chunk is 232 KB.

Where the work ended, on 2026-12-22, with all of the above in place. Same profiles, the median of three runs; the machine was busy with other work, which moves these figures by about a tenth. The scene opens 0.6 s after its first frames, once the loading sign has said so and while the resume and the scene cross-fade, and the show starts 0.6 s after that: the two last columns include that wait, which the earlier tables' "Show starts" did not have.

| Profile                   | Resume painted | Scene's code run | First frames     | Scene opens | Show starts | Longest task from the scene's code arriving |
| ------------------------- | -------------- | ---------------- | ---------------- | ----------- | ----------- | ------------------------------------------- |
| Fast                      | 0.10           | 0.28             | 0.54 (from 0.73) | 1.14        | 1.75        | under 0.05 (from 0.14)                      |
| Slow                      | 0.26           | 2.16             | 2.42 (from 2.65) | 3.03        | 3.63        | under 0.05 (from 0.13)                      |
| Slow, processor 4× slower | 0.31           | 2.27             | 3.07 (from 3.48) | 3.67        | 4.29        | 0.14 (from 0.45)                            |
| Fast, processor 6× slower | 0.30           | 0.72             | 1.99 (from 2.04) | 2.60        | 3.21        | 0.25 (from 0.63)                            |
| Slow, second visit        | 0.20           | 0.40             | 0.65 (from 0.86) | 1.25        | 1.86        | under 0.05                                  |

On a slow connection the first frames come 0.3 s after the scene's code, so what is left of the wait there is the download itself: 232 KB at 1.6 Mbps is about 1.2 s, behind the page and its own script.

### Frames at rest

| View                                | Frame work, 95th percentile | Draw calls |
| ----------------------------------- | --------------------------- | ---------- |
| Career overview, and the first view | 2.7 ms                      | 36         |
| A career stop (seven)               | 2.5 to 2.7 ms               | 36         |
| Drive, before the first input       | 2.6 ms                      | 36         |
| Projects overview                   | 3.2 ms                      | 61         |
| A project (six)                     | 2.6 to 3.0 ms               | 36 to 52   |
| Contact                             | 2.7 ms                      | 34         |

Budget: 8 ms at the 95th percentile and 150 draw calls, in any view. The median is 1.4 to 2.1 ms.

### Frames while moving

| Move                                                                   | Frame work, 95th percentile | Slowest frame           | Most draw calls |
| ---------------------------------------------------------------------- | --------------------------- | ----------------------- | --------------- |
| Arrival from above (after the first 20 frames)                         | 2.9 ms                      | 20 ms (the first frame) | 36              |
| Drive to the last career stop                                          | 3.0 ms                      | 3.8 ms                  | 36              |
| Between stops                                                          | 2.8 ms                      | 3.2 ms                  | 36              |
| To the projects overview                                               | 3.6 ms                      | 5.6 ms                  | 61              |
| From bay to bay                                                        | 3.1 ms                      | 3.5 ms                  | 59              |
| To contact                                                             | 3.0 ms                      | 3.6 ms                  | 46              |
| To Drive, swinging to the chase camera                                 | 3.7 ms                      | 4.8 ms                  | 81              |
| A whole lap, driven with the keys (about 26 s), timed by the lap timer | 2.7 ms                      | 5.5 ms                  | 79              |

The adaptive resolution stayed at the device's full pixel ratio throughout.

### The lit look with all the tarmac wet

Taken on 2026-12-17 in the development server, at 1280 × 720 and 2×, before and after the wet ground grew from the main straight to the whole lap and every paved place. The mirror's picture is drawn once a frame either way; what grows is the share of the window the wet surface covers.

| View              | Frame work before, median | After, median | 95th percentile after | Draw calls |
| ----------------- | ------------------------- | ------------- | --------------------- | ---------- |
| The grid          | 0.7 ms                    | 0.8 ms        | 2.6 ms                | 73         |
| Career overview   | 1.3 ms                    | 0.9 ms        | 2.2 ms                | 97         |
| Projects overview | 1.6 ms                    | 1.5 ms        | 1.9 to 4.6 ms         | 142        |
| Contact           | 1.2 ms                    | 1.2 to 1.5 ms | 2.8 to 3.1 ms         | 85         |

The medians did not move by more than the run-to-run spread. Draw calls count both pictures of the scene.

### The lit look's grass

Taken on 2026-12-18 in the development server, the camera held at three poses, with the patterned grass and with the flat green (`?grass=off`, removed when the tiers came), turn about, three runs each. The grass is still one surface, so the cost is a little arithmetic for each of its pixels and one draw call for the band beside the track.

| View                        | Frame work, median, flat | Patterned     | Draw calls, flat | Patterned |
| --------------------------- | ------------------------ | ------------- | ---------------- | --------- |
| The grid                    | 0.7 to 0.8 ms            | 0.8 ms        | 75               | 76        |
| Low over the infield        | 0.7 to 0.8 ms            | 0.6 to 0.8 ms | 70               | 71        |
| The whole circuit from high | 1.0 ms                   | 1.0 ms        | 106              | 107       |

No difference beyond the run-to-run spread. At four times the pixels (2560 × 1440 at 2×), where the GPU and not the display sets the pace, the same views drew 230 to 254 frames in four seconds either way.

### Triangles and memory

From `?perf` and the browser's own counters, after a forced garbage collection.

| View              | Triangles drawn | Geometries on the GPU | Textures | JavaScript heap |
| ----------------- | --------------- | --------------------- | -------- | --------------- |
| The first view    | 40,600          | 35                    | 6        | 9.8 MB          |
| Projects overview | 42,200          | 54                    | 8        | 8.9 MB          |
| Contact           | 35,400          | 32                    | 6        | 8.6 MB          |
| Driving           | 35,400          | 73                    | 11       | about 10 MB     |

The whole scene holds about 61,000 triangles; the camera's view culls the rest. Geometries and textures grow as the car first sees each part of the circuit, then stay.

### Size

| What                                        | Gzipped | Ceiling | Budget |
| ------------------------------------------- | ------- | ------- | ------ |
| JavaScript before the resume is interactive | 73 KB   | 75 KB   | 80 KB  |
| All JavaScript, with the scene              | 342 KB  | 345 KB  | 400 KB |

three.js is the largest part, then React and React Three Fiber; `npm run size:check` prints each share. Little of it can shrink further without changing libraries: three.js is mostly its WebGL renderer, which brings its own shadow, XR and environment-map code whether the scene uses them or not, and keeps about 4 KB of its animation system through assignments the bundler cannot drop; React Three Fiber is one fixed module; React DOM is the whole client. Only the three.js classes the scene uses are bundled (`src/scene/threeCatalog.ts`). three.js also ships the shader text of every built-in material, about 30 KB gzipped, most of it for materials and features this scene never draws with: the build keeps the text the scene's four kinds of material can reach (basic, Lambert, points and sprites) and drops the rest, with the branches for shadows, morphing, skinning, the extra texture maps and tone mapping (`scripts/three-shaders.ts`), which takes 19 KB off the scene's download and leaves every view the same to within the difference between two runs. And the build leaves out Vite's modulepreload polyfill, since every browser that can draw the scene supports modulepreload. The build also strips comments and indentation from the shader text (`scripts/glsl-strip.ts`), which the minifier would leave as written. This project's own code is about 100 KB, spread over many files, none over 5 KB; the resume is in `index.html` itself and its text is in the first chunk too, because the page hydrates it; everything else loads with the scene. Nothing else is downloaded: no models, textures or fonts.

### Pictures

The scene itself downloads none. A project's panel loads that project's screenshots when it opens, and only then (ADR 8): between 124 and 327 kB for a project's one to three pictures (soundscape 124, bubble-box 172, stellar 164, solar 252, fore 327; elemental has none), 1.0 MB for all five together. Each file is under 200 kB. They are not part of the JavaScript sizes above.

## What keeps it cheap

- **One draw call per object, or per kind of object.** The garage's shell and props, a bay, the tower, the car's body, the boards: each is a list of simple shapes baked into one geometry with a color per vertex (`scene/mergeParts.ts`). Things that repeat (tires, curbs, trees, masts, the crowd, the six bays, the name's cubes, the start lamps) are instanced.
- **Text shares textures.** The garage's five screens are one canvas and one mesh; the bays' name boards share one atlas, and so do all the boards round the lap. Each glow texture is drawn once and shared by everything that uses it.
- **Screens redraw rarely.** On a route change, and the skills screen every two seconds; never per frame.
- **Proximity focus costs nothing per frame.** The slice the car is in is a few lines of arithmetic in the driver's step; the bays' lights and the card change only when it changes.
- **Small motions are cheap.** The dust is a second pool of the smoke's particles (one draw call); the two flags move eighteen vertices; the tower's ring changes one color.
- **Glow without a post-processing pass.** Unlit colors and a few additive sheets and sprites.
- **Shadows without shadow maps.** A dark disc under the car.
- **Shaders compile ahead, and nothing is drawn until they have.** Once the scene has mounted, every material is compiled at once and in parallel where the browser allows (`compileAsync`), for the kind of surface the tier draws into, and the first frame waits for it ("Load, by stage" above).
- **Few triangles where things repeat.** A tire in the wall is a ten-sided cylinder with no bottom cap (30 triangles, from 48; about 840 tires), and a spectator's head is a twenty-sided ball shaded round (20 triangles, from 80; 400 heads). Together they had been 72 % of the scene's 100,000 triangles; the scene now holds about 61,000.
- **A fixed-step simulation** of one car, with one search of the track per step that the zone and map code reuse.
- **No per-frame allocation.** Frame code mutates refs and reused objects; the session, the director and the smoke are tested for it.
- **The frame loop stops** while the page is hidden or the graphics context is lost.
- **three.js is tree-shaken** through a catalog of the classes the scene uses, and its shader library is trimmed to the materials the scene draws with (ADR 3).

## Looked at and left alone

Measured, and too small to change:

- **The crowd's bob** rewrites 400 small matrices each frame. A profile of the main thread while driving did not show it among the costs (under 0.3 % of the samples), so it was not moved into a vertex shader.
- **Small closures created per frame** in the car and the trackside. The same profile had the main thread idle about 96 % of the time, and the scene's own frame code well under 0.1 ms a frame.
- **A service worker.** A second visit on a slow connection draws its first frames in 0.65 s without one: the host answers each file with a short "not changed" and nothing is downloaded again. A worker would add stale-version handling for little gain on a page most people visit once.
- **Leaving the resume unhydrated until the scene mounts.** Hydration takes 8 ms on this machine, 34 ms at 4× and 74 ms at 6×, and it ends before the scene's code has arrived on every profile, so it is never between a visitor and the first frame.
- **Parts of the scene arriving after the first frame.** Every place is already in the picture in the show's first frame, so nothing could come later unseen. The scene is built in steps before that frame instead ("Load, by stage").
- **Splitting the scene's chunk.** What the first frame does not need is about 17 KB of it, or 0.08 s on a slow connection.
- **The rest of three.js's renderer.** Its XR, shadow-map, environment-map and animation code come to about 16 KB gzipped together, and none of it can be left out without patching the library's source.
- **The screens' texture**, 2048 × 1024, is sent to the GPU again each time the skills move on (every two seconds). In Chromium that takes about 0.1 ms and drops no frame. Safari may copy it more slowly; it needs a real device to tell.

### With the expansion's features

Taken with `dev/lx-cost.mjs` against the dev server on the GPU, after the Showcase Lap, the sky and lens, the rain, the spray and the grandstand's cards (since removed) were in. The 95th percentile of frame work in milliseconds, the most draw calls in any frame, and the median frame work. The budget is 8 ms and 280 draw calls.

| View              | High               | Medium             |
| ----------------- | ------------------ | ------------------ |
| Drive             | 1.70 ms, 87, 1.20  | 5.30 ms, 83, 1.30  |
| Career            | 5.30 ms, 122, 2.50 | 5.40 ms, 115, 3.70 |
| Projects          | 4.90 ms, 169, 2.40 | 5.20 ms, 163, 2.40 |
| Contact           | 1.60 ms, 210, 1.40 | 2.00 ms, 203, 1.70 |
| Landing, 6.5 s in | 1.70 ms, 86, 1.20  | 5.00 ms, 82, 1.20  |

The worst view is 5.4 ms and 210 draw calls. The medium tier's 95th percentile moves by a few tenths from run to run on this machine; its medians are 1.2 to 3.7 ms. The spray emits 60 puffs a car; halving that would be the first cut if a view ever went over.

## Not yet measured

- A mid-range phone and Safari on an iPhone: the budget there is 30 frames a second, by lowering resolution first. It needs real devices.

## The tiers

The lit look comes in three tiers (`core/quality.ts`), chosen once when the page loads. `TIER=high npm run perf` (or `medium`, `low`) measures a tier: it adds `tier=<tier>` to every address the spec opens. Taken on 2026-12-18 on the same machine and settings as above, with the whole circuit in place (the tunnel, the field, the career tower, the skills wall and the opening show's volley); the load average was 3 to 5 for the runs, 12.7 as the first started. Budgets: 8 ms at the 95th percentile in every view; draw calls 280 on high and medium (the mirror's second picture is counted), 150 on low. Every view of every tier passed, so no setting was lowered.

Worst view per tier, 95th percentile and the most draw calls in any frame: high 5.5 ms and 209; medium 5.2 ms and 203; low 4.2 ms and 92.

### Stations, 95th percentile frame work and draw calls

| View                      | High             | Medium          | Low            |
| ------------------------- | ---------------- | --------------- | -------------- |
| Drive, before first input | 3.9 ms, 99       | 5.0 ms, 93      | 3.8 ms, 37     |
| Career overview and stops | 3.7–4.7 ms, 103  | 3.8–4.7 ms, 97  | 3.0–3.5 ms, 38 |
| Projects overview         | 5.4 ms, 163      | 4.5 ms, 157     | 4.2 ms, 69     |
| A project (six)           | 4.2–5.5, 105–145 | 4.1–5.0, 99–139 | 3.2–4.2, 40–60 |
| Contact                   | 4.5 ms, 104      | 4.2 ms, 98      | 3.7 ms, 42     |

### Moves, the driven lap and the arrival

| Run                    | High        | Medium      | Low        |
| ---------------------- | ----------- | ----------- | ---------- |
| Moves (worst of six)   | 5.5 ms, 209 | 5.2 ms, 203 | 4.1 ms, 92 |
| Driven lap             | 4.4 ms, 186 | 4.5 ms, 184 | 3.7 ms, 85 |
| Arrival, after warm-up | 5.1 ms, 101 | 4.8 ms, 95  | 3.6 ms, 37 |

Each cell is the 95th percentile and the most draw calls in any frame. The first frame of the arrival takes 19 to 21 ms on every tier (shaders compile); the slowest frame there is about 100 ms on the lit tiers and 20 ms on low. The slowest single frame in a move is 14 ms on the lit tiers (the swing to the projects overview) and the slowest on the driven lap is 18 ms on high, 11 ms on medium and 6 ms on low.

### The garage crew

Taken on 2026-12-18 on the production build, `TIER=<tier> npm run perf`, the career overview and its seven stops (the crew is in view in all of them). The crew is three small figures, each one body mesh and one shadow mesh: six draw calls. The figures are drawn on every tier. The "before" column is the "after" minus those six, since the run without the crew was not taken separately.

| Career view, draw calls | High | Medium | Low |
| ----------------------- | ---- | ------ | --- |
| Before the crew         | 109  | 103    | 38  |
| With the crew           | 115  | 109    | 44  |
| Budget                  | 280  | 280    | 150 |

Frame work in the career views stays at 3.6–4.1 ms at the 95th percentile on every tier (budget 8 ms). The stations table above was taken before the crew and the later jump works, so its career figures (103, 97, 38) are lower.

### The AI cars

Taken on 2026-12-18 on the production build, `TIER=<tier> npm run perf -- -g "driven lap|on the landing"`, at 1280 × 720 and 2×, frame work and draw calls as above. Each AI car is the car's body, wheels and shadow, drawn twice on the lit tiers where the mirror shows it. "Without" is a plain run, "with" adds `CARS=on`, all four AI cars (taken when the count was an address option; `CARS=on` gives the same four). Budgets: 8 ms at the 95th percentile, and 280 draw calls on high and medium, 150 on low. Every row stays under 90% of its budget (252 draw calls on the lit tiers, 135 on low), so the cars are drawn as separate meshes, not instanced, and every tier mirrors them.

| Run                                         | High (without → with) | Medium (without → with) | Low (without → with) |
| ------------------------------------------- | --------------------- | ----------------------- | -------------------- |
| Driven lap, 95th percentile                 | 4.4 → 5.3 ms          | 4.8 → 5.2 ms            | 3.5 → 4.6 ms         |
| Driven lap, most draw calls                 | 198 → 226             | 190 → 234               | 86 → 101             |
| Landing 15 s after opening, 95th percentile | 4.9 → 4.8 ms          | 4.2 → 5.3 ms            | 3.5 → 4.5 ms         |
| Landing 15 s after opening, most draw calls | 164 → 222             | 158 → 216               | 71 → 100             |

The driven lap is one whole lap with the keys from the garage; the AI cars are in view only part of it, so its most draw calls rise by less than the landing's. At 15 s on the landing all four cars have been let go and are on the main straight in the camera's view: about 14 draw calls a car on the lit tiers and 7 on low. The worst row is medium's driven lap, 234 of 280 (84%). Frame work differs from run to run by about as much as the table shows.

With the AI cars racing one another and passing the visitor's car (taken again later on 2026-12-18, four cars, the same command): high, driven lap 5.2 ms and 225 draw calls, landing 5.3 ms and 222; low, driven lap 5.6 ms and 94, landing 5.5 ms and 100. The racing rule changes where the cars are, not what is drawn, so the draw calls are as before and frame work is within the run-to-run spread.

The cartoon reaction when two cars touch (`scene/BonkStars.tsx`) adds one draw call, its stars, mounted only with the AI cars, and drawn again in the mirror on the lit tiers. Taken on 2026-12-18 on the dev server at a fixed camera on the drive (`?cam=`), 360 frames: high 85 → 93 draw calls with one AI car (before the grid of five) and its stars, frame work 1.0 → 1.2 ms median and 4.3 → 4.4 ms at the 95th percentile; low 37 → 41 draw calls, 0.7 → 0.7 ms and 3.4 → 3.3 ms. Within every budget.

## The opening show

Taken on 2026-12-18 on the production build, the page opened on the landing with `?perf&quality=off` at 1280 × 720 and 2×, the show played live with no input, three runs a tier, frame work as above (to the end of the GPU's work) and draw calls counted at the WebGL calls. The show's clock is taken from when the page marks the show as playing; the volley is the 5.8 to 9 s of it. The volley's points are `QUALITY_OF.sparks` (4000, 2000 and 1000) and the swarm's 261 drones are on every tier. The budget for the volley is 12 ms at its worst frame; it held on every tier, so no tier's sparks were halved.

|                                                                     | High          | Medium        | Low                   |
| ------------------------------------------------------------------- | ------------- | ------------- | --------------------- |
| First twenty frames: median                                         | 1.5 ms        | 1.5 to 1.6 ms | 1.4 to 1.5 ms         |
| First twenty frames: first frame                                    | 31 to 41 ms   | 30 to 39 ms   | 30 to 40 ms           |
| First twenty frames: slowest (one shader-compile stall, 14th frame) | 124 to 143 ms | 122 to 141 ms | none beyond the first |
| First twenty frames: most draw calls                                | 215           | 211           | 99                    |
| Volley: 95th percentile                                             | 4.1 to 5.1 ms | 4.3 to 5.3 ms | 4.1 to 4.2 ms         |
| Volley: worst frame                                                 | 8.9 ms        | 7.4 ms        | 5.6 ms                |
| Volley: most draw calls                                             | 178           | 172           | 78                    |
| Whole show: most draw calls                                         | 221           | 215           | 99                    |

The stall in the first twenty frames is not the show's: the same frame took 120 to 141 ms on the lit tiers before the show was added (measured at the commit before it, below), and it is the size of the compile stall the arrival already shows.

### The landing after the show, against before

The show's swarm and volley mount only while it plays and unmount, geometry disposed, when it ends. Counted 15 s after the page opened, over the last 60 frames, with the same address, size and wait, three runs a tier (identical each run). "Before" is the commit before the show (`98f106e`: the lit look and the landing, with the camera's opening move and no track works), built on its own; "reduced motion" is today's build where the show never plays.

|                                             | High | Medium | Low |
| ------------------------------------------- | ---- | ------ | --- |
| Draw calls, before the show                 | 154  | 148    | 66  |
| Draw calls, today, after the show's tail    | 156  | 150    | 67  |
| Draw calls, today, reduced motion (no show) | 156  | 150    | 67  |
| Geometries, before the show                 | 93   | 91     | 86  |
| Geometries, today, after the show's tail    | 96   | 94     | 89  |
| Geometries, today, reduced motion (no show) | 72   | 70     | 65  |

The show leaves no draw call behind: with and without it, today's landing draws the same number (156, 150 and 67). The 2 draw calls (1 on low) and 3 geometries more than before the show are the track's new works (the tunnel, the field, the tower) in view on the landing. The geometries differ with and without the show for another reason: the geometries on the GPU count what the camera has seen so far, and the opening move flies over the whole circuit, which uploads the geometry of every place it passes and keeps it (24 more on high; the same 22 to 24 more were there before the show, 93 against 71). So compare geometries only for the same route and wait. `?perf`'s `data-calls` reads 1 on the lit tiers because it counts only the last pass (the composite); the table counts every draw call.
