# 3. Rendering: three.js and React Three Fiber, and nothing else

- Status: accepted
- Date: 2026-11-27
- Amended by [ADR 12](0012-lit-look-and-tiers.md): a bloom pass, a tone curve and a mirror render are used on the lit tiers.

## Context

The scene must look striking, start fast and run on phones. The priorities, in order: impressive, then performant, then broadly compatible. Every library added to a 3D page is paid for in download size by every visitor.

## Options

- **three.js with React Three Fiber only.** The scene is a React tree; three.js is tree-shaken to the classes used. Text, glow and helpers are written here.
- **Add drei.** Many ready helpers (text, cameras, loaders), but it is easy to pull in tens of kilobytes for a few lines of use, and its text needs a font download.
- **Add a post-processing library for bloom.** Real bloom would suit a lit sign and floodlights at night, but it adds a library, extra render passes on every frame, and its cost is highest on the phones with the least to spare.
- **Add a state library.** The state here is the address and a few flags; `useSyncExternalStore` over small modules covers it.
- **Model files (glTF).** A richer car, but downloads at start-up, a loader, and licences to track.
- **WebGPU renderer.** Not yet available everywhere; no benefit for a scene this size.

## Decision

- three.js through React Three Fiber, WebGL 2. No drei, no post-processing library, no state library. (The car's motion is ADR 5: no physics engine either.)
- All geometry is built in code from simple shapes. No model, texture or font files are downloaded at start-up.
- Short text in the world (name boards, the garage screen, the monogram) is drawn to canvas textures with the system font. The name sign is built from lit cubes, one per dot of a 5 × 7 letter grid. Anything longer than a label is DOM over the canvas.
- Glow is done with unlit emissive colours and additive halos. No bloom pass.
- No shadow maps: a soft dark disc under the car. No tone mapping, so every surface shows the colour the palette gives it.
- Only the three.js classes in use are registered with React Three Fiber, as in trail and solar, so the rest is left out of the bundle.
- The build trims three.js's shader library the same way. three.js ships the shader text of every built-in material in one object the bundler cannot tree-shake. A build plugin (`scripts/three-shaders.ts`) keeps the text that the materials in use can reach (basic, Lambert, points, sprites and the background) and, inside it, removes the branches for features the scene never turns on: shadow maps, morphing, skinning, texture maps other than `map`, `alphaMap` and `envMap`, clipping planes, spot and area lights, and tone mapping. That is about 19 KB gzipped of the scene's download. The plugin holds both lists, and it fails the build when three.js's file is not laid out as it expects.
- The scene is a lazily loaded chunk. The plain resume paints first and does not wait for it.

## Consequences

- The whole page stays within the size budget in `docs/standards.md`, and start-up needs one HTML file, which holds the stylesheet (ADR 7), and the scripts.
- The car and the buildings are stylised and simple: a toy, not a scale model. If the car cannot be made to look good from code, a small compressed model for it is the fallback, by a new ADR that records its size and licence.
- The catalogue and the shader trim apply to the build only; the dev server has all of three.js. A class, a material or a renderer feature outside their lists therefore works in development and is missing from the build until the list names it. Tests compare the scene's source with both lists, and the browser tests run the build.
- Bloom can be revisited after the scene is complete, with its measured frame cost on a phone in the ADR.
