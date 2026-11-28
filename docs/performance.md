# Performance

Measured numbers for the production build, and how to take them again. The budgets are in `docs/standards.md`.

## How to measure

- `npm run perf` builds the app, serves it with `vite preview` and runs `e2e/perf/perf.spec.ts` in Chromium on the GPU, one test at a time, at twice the CSS resolution (a laptop's Retina screen) with the adaptive resolution pinned (`?quality=off`). It is not part of `npm run test:e2e`: run it before and after any change that could cost load or frame time.
- **Load** is taken three times with the cache off, on a "fast connection" (20 Mbps down, 40 ms round trip) and on Lighthouse's slow mobile profile (1.6 Mbps, 150 ms). Two moments are read: the resume painted (first contentful paint; the resume is in the HTML, ADR 7) and the scene drawn (the mark `circuit:scene-drawn`, two frames after the renderer is ready, which is when the resume gives way to the scene).
- **Frame work** is the time one frame takes from the start of its callback to the end of the GPU's work (`gl.finish`), so it is the cost of a frame, not the display's refresh interval. Only frames that drew are counted, and draw calls are counted at the WebGL calls themselves.
- **The driven lap** is driven inside the page with key events: a small follower steers toward a point 15 m ahead on the centre line, as a visitor's keys would, for one whole lap from the garage. With `?perf` the page exposes the car's live pose (`window.circuitCar`) for it.
- `npm run size:check` reports the gzipped JavaScript and where it goes by package.
- In the browser, `?perf` shows draw calls, triangles, frame interval and the pixel ratio over the scene.

## Results

Taken on 2026-11-28 on an Apple M1 Pro laptop, 1280 × 720 CSS pixels at 2×. Ranges are across two runs.

### Load

| Connection      | Resume painted | Scene drawn | Budget        |
| --------------- | -------------- | ----------- | ------------- |
| Fast (20 Mbps)  | 0.12 s         | 0.63 s      | 1 s and 2 s   |
| Slow (1.6 Mbps) | 0.39 s         | 2.27 s      | reported only |

The first load of a fresh browser also starts its GPU process: that run drew the scene at 0.7 to 2.2 s, the two after it at about 0.63 s. On the slow connection the scene's chunk (three.js) is what the two seconds are spent on; the resume is readable throughout.

### Frames at rest

| View                  | Frame work, 95th percentile | Draw calls |
| --------------------- | --------------------------- | ---------- |
| Home (the first view) | 3.0 to 4.3 ms               | 35         |
| Career overview       | 3.0 ms                      | 35         |
| A career stop (seven) | 3.0 to 3.8 ms               | 35         |
| Projects overview     | 3.8 to 4.1 ms               | 60         |
| A project (six)       | 3.2 to 4.3 ms               | 35 to 51   |
| Contact               | 3.3 ms                      | 33         |

Budget: 8 ms at the 95th percentile and 150 draw calls, in any view. The median is 0.6 to 1.9 ms.

### Frames while moving

| Move                                           | Frame work, 95th percentile | Slowest frame                                | Most draw calls |
| ---------------------------------------------- | --------------------------- | -------------------------------------------- | --------------- |
| Arrival (after the first 20 frames)            | 2.8 to 2.9 ms               | 60 ms (the first frame: shaders, geometry)   | 35              |
| The first view to the last career stop         | 3.0 ms                      | 3.9 ms                                       | 35              |
| Between stops                                  | 2.9 to 3.2 ms               | 4.5 ms                                       | 35              |
| To the projects overview                       | 3.6 to 3.8 ms               | 17.9 ms (one frame, as the paddock comes in) | 60              |
| From bay to bay                                | 3.3 to 3.5 ms               | 4.9 ms                                       | 58              |
| To contact                                     | 3.0 to 3.1 ms               | 3.8 ms                                       | 45              |
| Home, swinging to the chase camera             | 3.5 to 3.7 ms               | 11.3 ms                                      | 78              |
| A whole lap, driven with the keys (about 26 s) | 2.7 to 3.2 ms               | 15 ms                                        | 73              |

The adaptive resolution stayed at the device's full pixel ratio throughout.

### Size

| What                                        | Gzipped | Ceiling | Budget |
| ------------------------------------------- | ------- | ------- | ------ |
| JavaScript before the resume is interactive | 73 KB   | 76 KB   | 80 KB  |
| All JavaScript, with the scene              | 299 KB  | 300 KB  | 320 KB |

three.js is the largest part, then React and React Three Fiber; `npm run size:check` prints each share. The resume is in `index.html` itself. Nothing else is downloaded: no models, textures or fonts.

## What keeps it cheap

- **One draw call per object, or per kind of object.** The garage's shell and props, a bay, the tower, the car's body, the boards: each is a list of simple shapes baked into one geometry with a colour per vertex (`scene/mergeParts.ts`). Things that repeat (tyres, kerbs, trees, masts, the crowd, the six bays, the name's cubes, the start lamps) are instanced.
- **Text shares textures.** The garage's five screens are one canvas and one mesh; the bays' name boards share one atlas, and so do all the boards round the lap.
- **Screens redraw rarely.** On a route change, and the skills screen every two seconds; never per frame.
- **Glow without a post-processing pass.** Unlit colours and a few additive sheets and sprites.
- **Shadows without shadow maps.** A dark disc under the car.
- **A fixed-step simulation** of one car, with one search of the track per step that the zone and map code reuse.
- **No per-frame allocation.** Frame code mutates refs and reused objects; the session, the director and the smoke are tested for it.
- **The frame loop stops** while the page is hidden or the graphics context is lost.
- **three.js is tree-shaken** through a catalogue of the classes the scene uses (ADR 3).

## Looked at and left alone

The measurements did not ask for these, so they were not done: moving the crowd's bob into a vertex shader (400 small matrices are rewritten each frame), tyres with fewer sides (the tyre wall is most of the scene's triangles), and removing the small closures created per frame in the car and the trackside. Frame work is under half the budget everywhere with them as they are.

## Not yet measured

- A mid-range phone and Safari on an iPhone: the budget there is 30 frames a second, by lowering resolution first. It needs real devices.
