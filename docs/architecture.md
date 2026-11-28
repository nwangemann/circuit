# Architecture

The circuit, the car and its handling, the camera, the trackside, the title block and navigation are built: the site opens on the car parked in the garage, the visitor can drive anywhere, and every place opens by parking, by a control or by its link, with the car parked there and the camera at its station. The garage and the paddock's bays are built and a panel shows each place's content; every bay holds its project's model. This page describes the structure the code follows and lists the modules that exist now. A module is added here in the same change that adds it.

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

There are two modes, and the address decides which (ADR 4). Driving is built. Of visiting, the car's part is built (it is held in the place's box until the visitor drives away); the camera rests at the place's station, and the panel is not built.

**Driving (`#/`).**

1. Keys or the touch stick set a throttle and a steering value, each from −1 to 1.
2. Each frame, the simulation advances in fixed steps of 1/120 s (`core/sim.ts`, `core/car.ts`) and writes the car's pose, interpolated between the last two steps.
3. The camera director follows that pose with the chase camera. Until the first input it rests at the first view of the garage instead, then swings round the car to the chase position. Nothing else moves the car or the view.
4. When the car stops in a place's painted box, or the visitor presses the button that names the place (or `Enter` or `Space` with focus on the page), the address changes to that place. A move the car makes replaces the current history entry; a move from a control adds one.

**Visiting (any other address).**

1. A control (dock link, key, click in the scene, browser Back, or parking as above) changes the address, for example to `#/career/hovrtek`.
2. The route store parses it with `parseRoute`, rewrites it to its canonical spelling if needed, and notifies its subscribers.
3. The session (`core/session.ts`, run by the `Driver`) puts the car in that place's box: it glides if near, and is placed if far, on the first frame or under reduced motion. It holds the car there and takes no steering.
4. The camera director moves to the route's station (`stationFor`), swinging round the car from the chase position, or gliding from the previous station. The status line announces the place. The panel for the route shows its content.
5. Close, `Esc`, `H`, the dock's Home, or a quarter of a second of throttle or brake returns to `#/`. The car keeps the pose it was parked in, the box it sits in stays shut until the car has been out of it, and the camera swings back to the chase position.

A link, a key press, a click and parking all change the same address, so they always end in the same place.

## When the scene cannot draw

- **No WebGL, or a failure at start-up:** `SceneBoundary` catches it and shows the plain resume instead, with no link back to the 3D view.
- **The context is lost later** (a GPU reset, too many contexts): the scene stays mounted but hidden, its frame loop stops, and the plain resume shows. When the browser restores the context, the scene comes back.
- **The page is hidden** (another tab, a minimised window): the frame loop stops, and nothing is drawn until the page shows again.

## Content modules

- `content/types.ts`: the shapes: `Profile`, `CareerStop`, `Milestone`, `SkillGroup`, `PinnedRepo`, `Project`.
- `content/resume.ts`: `PROFILE`, `CAREER` (seven stops, oldest first) and `SKILLS`, plus `formatMonth` and `formatRange`.
- `content/pinned.json`: the pinned repositories, written by `npm run pinned`.
- `content/projects.ts`: `PROJECTS`: the pinned list joined with a display title, tags and which model each bay shows. An unknown repository gets the generic model.

## Core modules

- `route.ts`: the `Route` type and the link scheme. `parseRoute` and `formatRoute` convert between a route and a `location.hash`; `spaceRoute`, `parentRoute` and `stepRoute` are what the dock, Escape and the arrow keys do.
- `describe.ts`: `describeRoute`, the sentence the status line announces ("Career: Software Engineer at Extra Space Storage, stop 6 of 7"), `SPACE_LABELS`, the dock's names for the spaces, and `openLabel`, what the place button says ("Open Career", or "Open " and a project's title).
- `track.ts`: the circuit's centre line: fifteen control points (`TRACK_POINTS`) smoothed with a closed Catmull-Rom curve and sampled 600 times at load (`TRACK`), starting at the start line. `trackLength`; `poseAt(distance)`, the point and heading that far round the lap; `nearestOnTrack(x, z)`, how far a point is from the centre line and how far round the lap; `GRID`, where the car starts, square to the straight (heading π) although the tangent there is about 5° off; and `trackOutline()`, the loop as an SVG path. Its tests hold the lap length, the tightest corner, the extent, and that the track never comes near itself.
- `palette.ts`: every colour, with `contrast` to test text against WCAG AA.
- `car.ts`: the car's motion (ADR 5). `CAR` holds the handling numbers; `stepCar` advances a `CarState` by one step: the wheel follows the input, the throttle accelerates, brakes or reverses, the surface limits the speed, the car turns on a circle that widens with speed, moves, and is pushed out of any `Collider` or the boundary it touches. A touch at a shallow angle slides the car along the surface with little loss; a head-on one stops it. It can report each touch as a `Contact` (where, how hard the hit, how fast the scrape) for the scene to show. Allocation-free.
- `sim.ts`: the fixed step. `advance` runs `stepCar` in steps of 1/120 s for a frame of any length (at most twelve), `sim.contact` holds what the car touched during the latest frame, `sim.nearest` and `sim.surface` the nearest place on the track and the ground under the car after the latest step (one track search a step, which later code reads instead of searching again), and `poseForRender` gives the pose between the last two steps, so the same inputs give the same drive at any frame rate.
- `driver.ts`: a driver that follows the centre line by aiming at a point on it a little way ahead (`followTrack`, `steerToward`). Its test laps the circuit flat out from the grid in 22 to 25 seconds without straying 3.5 m from the centre line or touching grass: the proof that the track and the handling fit each other.
- `keys.ts`: the one keymap. `actionForKey(code, mode, focus, shift)` says what a physical key does while driving or visiting, given where the press landed (the page, a control, something that scrolls, a text field): a driving key, a step, open the place, reset, go to a space, up, home, the key list, or nothing. The Controls table in `docs/world.md` is its test table.
- `keyList.ts`: the rows of the key list, as data; a test checks every key in it against the keymap.
- `input.ts`: the driving keys as data. `KEY_MAP` maps W, A, S, D and the arrow keys (by physical key) to forward, back, left and right; `applyKey` and `clearInput` keep the set of held keys; `driveIntent` turns them, or the touch stick when no key is held, into the car's `CarInput`. Opposite keys cancel, and any held key beats the stick.
- `steering.ts`: the touch stick. `stickFromOffset` turns a thumb's offset into a deflection with a dead zone (`STICK`), `clampKnob` keeps the drawn knob inside its ring, and the floating-stick functions centre the stick where the thumb lands once it has moved past a tap.
- `layout.ts`: where things stand. So far: the boundary (`BOUNDS`), the paved shapes beside the track (`PAVED`), `surfaceAt(x, z, nearest)` (tarmac or grass, writing the nearest place on the track), the named positions (`GARAGE`, which is open toward the apron with a paved floor, `TOWER`, `GRANDSTAND`, `SIGN`, and `GANTRY`, which stands square across the track at the start line with a post 6.5 m either side), the solid things by name (`SOLIDS`) and in one list (`COLLIDERS`: the garage's back and side walls, six bays, the tower, the grandstand and the gantry posts), the grid pose, `START_POSE` (the career box in the garage, where the car starts and `R` returns it), the `Station` type (a resting view of the camera), `FLOODLIGHT` (where the one directional light shines from), `ZONE_RADIUS`, and `PLACE_BOXES`: where the car parks to open each place (inside the garage, the middle of the paddock, before each of the six bays, before the tower) and which way a car placed there faces: out, away from the building. `boxFor(route)` is the box a route parks in (the grid for home), `zoneAt(x, z)` the route of the box a point is in, `zoneIndexAt` the same without allocating, and `bayPlacement(i)` where each bay stands. `stationFor(route, ctx)` is where the camera rests for a route: it frames a subject of a set width and height in the part of the window the panel leaves free (`panelInset`, `PANEL`) and, for the first view, above the dock (`dockInset`, `DOCK`), from a set height and between a nearest and a furthest distance. Home is the vista at the garage's opening; `NAME_WALL` and `FASCIA` are the parts of the garage the stations and their tests aim at. The tests stand every station at sixteen window sizes inside the boundary, clear of every solid thing, with a clear line to its subject, and check that the first view holds the whole name wall and that a career stop holds the car, the screen and the start lamps.
- `ribbon.ts`: flat ground meshes as plain arrays: `ribbon`, a closed band either side of the centre line, `band`, a closed band between any two offsets from it (the edge lines), `boxOutlines`, painted rectangle outlines turned to a heading (the place boxes), and `pavedMesh`, the paved rectangles and circles. Every triangle faces up, which the tests check.
- `chase.ts`: the chase camera. `CHASE` holds its numbers; `stepChase` moves it one frame after the car: its own yaw follows the car's heading the short way round, a little lazily (so reversing does not swing it), and it stands behind along that yaw, further back with speed and higher and further back on a portrait window, looking a little ahead of the car. The first frame and every frame under reduced motion place it outright. A test projects the name sign's corners from the grid and checks the whole sign is in view on a phone and on a wide screen.
- `rig.ts`: camera travel between stations: springs that follow the current station, a cut on the first frame and under reduced motion, and an upward arc over long moves. The director runs it.
- `director.ts`: the one camera for both modes. `stepDirector` works out the chase pose every frame, keeps it inside the garage's walls and under its roof while the car is indoors, runs the rig toward the current station if there is one, and blends between the two as a swing round the car (bearing, distance and height from the car, not a straight line, so the camera never passes through the car when the two views face each other). A wider swing takes longer; the first frame and reduced motion cut; a visit that starts from driving begins at its own station.
- `gesture.ts`: turns wheel deltas and swipe distances into at most one step per gesture. After a step it stays locked until the input has been quiet for 350 ms, so a trackpad flick's inertia cannot step twice.
- `sky.ts`: the blue-hour sky as data: the gradient stops from the teal horizon up to deep blue (`SKY_STOPS`), the soft glow low toward −Z behind the name sign (`GLOW`), a seeded field of 400 stars (`createStarfield`), and the haze in the low-sky colour from 120 m to 420 m (`FOG`).
- `kerbs.ts`: the kerbs. `curvatureAt(d)` measures how sharply the centre line turns (over 2 m either side), `kerbSideAt(d)` puts a kerb on the inside of any corner tighter than 40 m, `kerbRuns()` lists those stretches and `kerbPieces()` lays 1.6 m blocks end to end along each, just outside the tarmac and alternating red and white, measured on the kerb's own line so they do not overlap on the inside of a bend. Runs shorter than three blocks are dropped, and so are blocks on paved ground, so a link road meets the track with no kerb across it.
- `scatter.ts`: where the trackside things stand. `tyreWall()` rings the boundary with tyres about 1.1 m apart, one radius outside it, every sixth white; `mastSpots()` puts ten floodlight masts at even spacing round the lap, 8 m beyond the outer edge, moving one on along the lap until it is clear of other track, paved ground and solids, each turned toward the track; `treeSpots(seed)` scatters 60 seeded trees on the grass, 9 m from the centre line and 4 m from paved ground, solids, place boxes and masts.
- `monogram.ts`: `initials(name)`, the letters of the monogram on the car, the garage and the favicon; `MONOGRAM`, its design (rounded square, corner and fit as the favicon); and `fitFontSize`, which sizes the letters to 70 % of the square.
- `glyphs.ts`: the name sign's block letters, A to Z as 5 × 7 grids (`GLYPHS`); `signLines` (first word on top, the rest below); `signCubes`, every lit cube's centre from the sign's centre-bottom with its `u` across the sign; and the sweep, a soft band 0.18 wide in `u` that crosses in 5 s and rests 2 s (`sweepCentre`, `sweepAt`, `cubeBrightness`). For this name: 261 cubes, 47.6 m wide, 14.3 m tall.
- `carLook.ts`: how the car's model moves with the simulation: front wheels steer with the wheel, all four spin by the distance travelled, the body rolls toward the outside of a turn and pitches with acceleration (both damped), a small bob at speed, and the brake light while braking. Under reduced motion the body holds still and the wheels still turn.
- `smoke.ts`: the pale smoke where the car touches a wall, fed each frame by the simulation's contact record. A pool of 64 particles in typed arrays, stepped in place (no allocation, seeded): a hit faster than 2 m/s gives a burst of up to 16, a scrape faster than 3 m/s leaves one every 1/30 s; each rises, drifts with a share of the car's velocity, grows and fades within 0.8 s. Under reduced motion a hit gives one still puff and a scrape nothing.
- `pinned.ts`: the GraphQL query for pinned repositories and `parsePinned`, which validates the answer.
- `damp.ts`: frame-rate independent smoothing and a critically damped spring.
- `quality.ts`: the adaptive resolution governor. `frame-stats.ts`: rolling frame-time statistics for the performance overlay.

`route.ts`, `describe.ts`, `gesture.ts`, `rig.ts`, `sky.ts` (with this world's data), `damp.ts`, `quality.ts` and `frame-stats.ts` come from trail with their tests; the last three are also shared with solar and elemental.

- `session.ts`: the car's session, one pure machine for driving, parking and the valet. `stepSession(session, route, input, dt, ctx)` drives the car on the home route and opens a place (`open`) once the car has stood still in its armed box for half a second; a box the car is sitting in when a visit ends is disarmed until the car has been out of it, and so is the garage at the start. On any other route it holds the car in that route's box: placed outright on the first frame, under reduced motion or from more than 40 m, otherwise glided on springs; a car that drove in keeps its heading, one sent by a link faces out. A quarter of a second of throttle or brake on a visit sends `leave`. At most one event a frame, and steady frames allocate nothing. `resetSession` is the return to the garage. The `Driver` runs it.

- `garage.ts`: the garage's parts as numbers, in the garage's own frame (x across, y up, z from the back wall to the opening; `garageToWorld` converts): the shell's boxes (walls, dark liners, roof, floor and centre lane, beams, fascia), the five screens on the back wall and their cells in one atlas, where the name stands, the start lamps, the monograms, the strips of light and their halos, the one lamp, and the props (cabinets, tyre stacks, spare wing, table). Its tests keep the props clear of the middle 8 m, the screens clear of each other and of the name, and the name inside the name wall.
- `screens.ts`: what the garage's five screens show for a route, as data from the content only (`screensFor`): the title, or the lap, organisation and years at a stop; the career's start years as ticks; which lap markers and start lamps are lit; six skills at a time; the project titles. `lapChart` is the circuit's outline and its seven markers fitted to a square.
- `signs.ts`: labels drawn into one canvas, as maths: `fitLabel` sizes a label's text to its cell, `packCells` lays cells out in rows, `cellUv` gives a cell's texture coordinates.
- `bay.ts`: one project bay's parts as numbers, in the bay's own frame (open front toward +Z): walls, dark liners, roof, floor, the plinth and its ring, the name board, the strips of light, and the size the project models fit.
- `tower.ts`: the control tower's parts as numbers, and `aerialLit`, when its lamp is on.
- `project.ts`: `projectPoint`, where a world point lands in a camera's view; the station tests use it.

## State modules

- `route.ts`: mirrors the address. `currentRoute`, `subscribeRoute` and `go`, which sets the hash: as a new history entry for a move from a control, or in place of the current one (`replace`) for a move the car makes.
- `zone.ts`: the armed box the car is in while driving (an index into `PLACE_BOXES`, or −1) and the route it opens. The `Driver` writes it when it changes. The place button and the keys read it, so the interface needs nothing from the layout.
- `commands.ts`: requests from the interface to the scene that are not routes: `requestReset` (the `R` key), which the `Driver` handles while it is mounted.
- `help.ts`: whether the key list is showing.
- `input.ts`: whether the latest input was the keyboard, so panels move focus only for keyboard users.
- `known.ts`: the stops and projects that exist (`KNOWN`), with `stopIndex` and `projectIndex`.
- `motion.ts`: the reduced-motion setting.
- `visibility.ts`: whether the page is hidden, and whether the WebGL context is lost.
- `moved.ts`: whether the visitor has driven yet. False until the first throttle, brake or steering input or the first visit to a place, which the `Driver` reports with `markMoved` (it notifies once), then true for the rest of the visit. The first view and the full title block last until then.
- `carPose.ts`: the car as drawn this frame (`x`, `z`, `heading`, `speed`, `steer`, `throttle`). One plain mutable object that the `Driver` writes every frame and other per-frame code reads; not React state, with no subscribers.

## Scene modules

- `Scene.tsx`: the canvas, the renderer's colour settings (sRGB, no tone mapping), and the watch on the WebGL context. It stops the frame loop while the page is hidden or the context is lost. It draws the sky and its haze, the lights, the ground and its paint, the kerbs, the name sign, the trackside, the garage, the paddock's bays, the control tower, and the driven car, seen by the camera director, with the touch stick beside the canvas.
- `Driver.tsx`: runs the car's session (`core/session.ts`). Each frame, before the camera, it reads the keys (or the touch stick) through `driveIntent`, marks the first throttle or brake input in `moved.ts`, steps the session for the current route, writes `carPose` and the armed zone (`state/zone.ts`), places the car's model, and passes the simulation's contact to the smoke. When the session says a place has opened, or that the visitor is driving away, it changes the route in place of the current history entry. The car starts in the garage; it handles the reset request (`R`) by putting the car back there while driving.
- `Car.tsx`: the car's model, about 3.6 × 1.9: tub, cone nose with the monogram, side pods, engine cover, helmet, visor and halo, front and rear wings, gearbox and brake light, four wheels with hubs, and a soft blob shadow. The body is a group that leans; the wheels are outside it so they stay on the ground. Each frame (after the `Driver`, before the camera) it steps `core/carLook.ts` from `carPose` and copies the result onto its parts. Its fixed parts are merged with vertex colours (`mergeParts.ts`): the body is one mesh plus the monogram and the brake light, and each wheel (tyre, hub and bar) is one, so the car costs 8 draw calls.
- `mergeParts.ts`: bakes each part's place and colour into its vertices and joins the parts into one geometry with three's `mergeGeometries` (from the `three` package's own utilities), so a model of many fixed parts costs one draw call.
- `glowTexture.ts`: a soft round glow on a small canvas, white in the middle and clear at the edge; the name sign's halos and the masts' halos tint it.
- `ContactSmoke.tsx`: draws `core/smoke.ts` as one `Points` (one draw call) in the garage wall's pale colour, with a small shader that clamps each puff's size on screen, softens its edge and depth-tests it at its nearest point so a wall does not cut it. The `Driver` passes it the simulation's contact; it steps after the `Driver` and before the camera.
- `signTexture.ts`: `signAtlas(labels)` draws short labels into one canvas with `core/signs.ts` and returns the texture and each label's texture coordinates, so many boards share one draw call.
- `monogramTexture.ts`: the monogram drawn once to a 256 px canvas and shared as one texture.
- `CameraDirector.tsx`: the only thing that moves the camera. It works out the station when the route, the window's shape or the first input changes it (`stationFor`; none while driving, the first view on home until the visitor first drives) and each frame, after the `Driver`, steps `core/director.ts` and copies its pose onto the camera.
- `Joystick.tsx`: the touch stick, copied from elemental. Shown only for a coarse pointer and only while driving: a fixed pad in the bottom-left corner on a wider touch screen, and on a phone a stick that appears where the thumb lands on the scene once the touch has moved past a tap. It writes into one `Stick` object that `App` creates and the `Driver` reads; a second finger, release, a hidden page or leaving the home route recentres it.
- `Sky.tsx`: the sky from `core/sky.ts`, copied from trail: a gradient shader on a sphere that moves with the camera (so it shows no parallax), with the glow and a little noise against banding, and the stars as points that brighten with height and twinkle slowly (still under reduced motion). It ignores fog and tone mapping, so its colours are the palette's own.
- `Ground.tsx`: the grass, the tarmac ribbon and the paved shapes, in flat colours, and the paint on them: the two white edge lines and the place boxes (one mesh), the chequered start line at the gantry (a 22 × 2 pixel canvas texture) and the white bracket of the grid slot. The flat layers are a centimetre or two apart, so each is also pulled toward the camera in depth (`polygonOffset`) to keep them from flickering when seen from far off.
- `Lights.tsx`: the two lights: a hemisphere light (the cool sky above, the grass below) and the warm floodlight from `FLOODLIGHT`. Its comment gives the light arithmetic behind the two intensities.
- `Kerbs.tsx`: the kerb blocks from `core/kerbs.ts`, one instanced mesh per colour.
- `Trackside.tsx`: what stands round the circuit, all of it instanced or merged: the tyre wall (two instanced meshes, black and white); the start gantry over the start line (posts and beam merged, five lamps, the monogram on the face the cars drive toward), with its beam at 9.5 m so it never hides the name sign from the grid; and the grandstand beside the main straight, facing the track, with a crowd of 400 instanced heads in five colours that bob on their own phases (still under reduced motion); ten floodlight masts (instanced poles and warm heads tilted toward the track, halos as one `Points`); and 60 trees (instanced cones in two greens on trunks), which the car passes through.
- `Garage.tsx`: the garage from `core/garage.ts`: the shell, the screens' frames and the props as one merged mesh; the strips of light as another; soft halos as flat additive sheets that face the opening (not point sprites, which have no upper size when the camera is near); one warm point light; the name in lit cubes on the back wall, with the hill sign's sweep; five screens as one mesh sharing one canvas texture, redrawn when the route changes and every two seconds when the skills move on (never per frame, and still under reduced motion); and seven start lamps on the fascia with halos, lit up to the open stop; the monogram at both ends of the fascia and on the floor (one mesh); and the circuit's outline as a loop of light turning over the table (still under reduced motion). About 11 draw calls in all. A click on the shell opens Career.
- `nameCubes.ts`: the name's cubes and their sweep, shared by the hill sign and the garage wall.
- `screenTexture.ts`: draws what `core/screens.ts` says onto the screens' atlas canvas, in the interface's colours and the system font.
- `Paddock.tsx`: the six project bays from `core/bay.ts` at `bayPlacement(i)`: the shells with their plinths as one instanced mesh, the strips and plinth rings as another, and the six name boards as one mesh sharing one label atlas (three draw calls), and each project's model on its plinth. A click on a bay opens its project (`opensEach`); a bay with no project is dark and opens nothing.
- `dioramas/`: the small model each bay shows for its project, copied from trail with its `build.ts` helpers (parts merged into one geometry with a colour per vertex) and `Halo.tsx` (a glow sprite): `Solar`, `Elemental`, `BubbleBox`, `Raindrop`, `Stellar`, `Fore`, and `Generic` (a lit crate with the repository's initial) for a repository with no model. `Diorama.tsx` chooses by `project.diorama`; `time.ts` holds them still under reduced motion.
- `Tower.tsx`: the control tower from `core/tower.ts` at `TOWER`: base, shaft, cabin, roof, aerial and the board's frame as one merged mesh, the glazing, the ring of light, the aerial's blinking lamp with a halo (steady under reduced motion) and "Contact" on the board. A click on it opens Contact.
- `NameSign.tsx`: the name sign from `core/glyphs.ts`, past the north boundary facing the grid: one instanced mesh of unlit cubes (one draw call), a soft additive halo behind each line, posts under every second letter of the bottom line, and the hill (`SIGN_HILL`). While the sweep is on the sign it repaints the cubes' instance colours each frame, then once when it leaves; under reduced motion it holds still.
- `QualityGovernor.tsx`: lowers the pixel ratio when frames run slow (`?quality=off` pins it).
- `PerfProbe.tsx`: feeds the `?perf` overlay: draw calls, triangles, mean and p95 frame time, pixel ratio, and a frame count in `data-frames`; and, for browser tests, the car's `data-x`, `data-z`, `data-speed` and `data-zone` (the link of the place whose box the car is in, or empty).
- `clickable.ts`: `opens(route)`, the props that make an object open a place: the click (unless the press moved more than 6 px) and the pointer cursor. `opensEach(routes)` does the same for an instanced mesh, by instance.
- `useKeyboardInput.ts`: keeps one `InputState` up to date from the window's key events. Which keys drive is the keymap's answer for the mode and the focus (on a visit `A`, `D` and the side arrows step instead); it ignores presses with a modifier, and releases every key when the window loses focus or the page is hidden. The `Driver` uses it.
- `threeCatalogue.ts`: the three.js classes the scene uses, registered with React Three Fiber one by one so the rest of three.js is left out of the build.

## Interface modules

- `App.tsx`: `?plain` shows the plain resume; otherwise the scene, loaded lazily, with the title block, the dock, the status line and the "Plain resume" link over it. It creates the touch stick's `Stick` object and hands it to the scene.
- `Resume.tsx`: the plain resume, at `?plain` and wherever the scene cannot draw.
- `SceneBoundary.tsx`: swaps the scene for the plain resume (see "When the scene cannot draw").
- `TitleBlock.tsx`: on the home route. In the first view the name and the title are in the scene, so the block is a card with the summary, the headline facts from `PROFILE` and the hint, clear of the car and the name wall: bottom left on a wide window (facts and hint only on a short one), across the foot of an upright phone under the garage. After the first move (`moved.ts`) it shrinks to the name and title in the top left corner. It takes no pointer input, and the page's heading stays the visually hidden `h1` in `App`.
- `Hint.tsx`: the one line in the title block that says what to do first, worded for keys or for touch.
- `Overlay.tsx`: everything shown only over the scene (the panel for the open place, the place button, the key list), as its own lazy chunk, so the code that paints the resume stays small.
- `Panel.tsx`: the panel over the scene: an `aside` with a small line, a heading, a scrolling body and Previous, Next and Close. A side panel on a wide window and a bottom sheet otherwise, laid out in `index.css` from the numbers the camera uses (`PANEL`), so the camera keeps its subject in the free part; the dock moves to the middle of the free part beside a side panel. Opened from the keyboard, focus moves to its heading; Close from the keyboard returns focus to the dock.
- `StopPanel.tsx`: a career stop ("Lap n of 7", role, organisation, dates, summary, growth, highlights, milestones, skills), and the career overview as seven links.
- `ProjectPanel.tsx`: a project ("Bay n of 6", title, description, tags, and "Repository" and "Live page" links that open in a new tab), and the projects overview as six links.
- `ContactCard.tsx`: the name, the title and the links from `PROFILE.links`.
- `KeyHelp.tsx`: the key list, a small dialog that `?` shows and hides (`state/help.ts`); it takes focus while open and gives it back.
- `PlaceButton.tsx`: shows while the car is in a place's armed box on the home route and names the place ("Open Career"). A click or tap opens it (`Enter` and `Space` from the page do the same, through `useKeys`). Part of the overlay.
- `Dock.tsx`: four links to the spaces, always on screen; the current one is marked.
- `useKeys.ts`: every keyboard control except the held driving keys. It looks each press up in the keymap (`core/keys.ts`) and changes the route, opens the place the car is at, or asks for the car to be put back in the garage. A held key's repeats are ignored.
- `keyFocus.ts`: where a key press landed (text field, scroller, page or control), the one test both keyboard hooks share.
- `useGestures.ts`: wheel, trackpad and swipe stepping. It counts only input that lands on the 3D view.
- `StatusLine.tsx`: a visually hidden line that announces each move to a screen reader.

## Scripts

- `scripts/fetch-pinned.ts`: `npm run pinned`. Fetches the pinned repositories and writes `src/content/pinned.json`.
- `scripts/three-catalogue.ts`: a build plugin that points React Three Fiber's `three` import at `src/scene/threeCatalogue.ts`.
- `scripts/size-check.mjs`: `npm run size:check`, copied from solar. Builds the app, fails when the gzipped JavaScript passes its ceilings (`docs/standards.md`), and prints the size of each package.
- `scripts/docs-check.mjs`: `npm run docs:check`. Fails when a package is installed but not listed in `docs/dependencies.md`, or the reverse.

## Testing

- Unit tests (`*.test.ts` next to the code) cover `src/core` and `src/content`. The content tests check the data itself: ids are link-safe and unique, stops are in date order, no stop steps backward, and no email address, phone number, or traffic or revenue figure is present.
- `scripts/favicon.test.ts` checks that the favicon shows the monogram's letters.
- `scripts/branding.test.ts` scans `src`, `docs`, `public`, the page, the read-me and the changelog for the names of the real sport, and fails on any.
- `scripts/three-catalogue.test.ts` checks that every three.js class the scene uses is in the list the production build keeps.
- Browser tests (`npm run test:e2e`) build the app, serve it with `vite preview` and run in headless Chromium:
  - `e2e/smoke.spec.ts`: the plain resume and its sections load, the scene starts without errors, and a link in another spelling is rewritten to its canonical form.
  - `e2e/drive.spec.ts`: the car starts in the garage, the keys drive it and `R` returns it; reversing back into the garage and stopping opens Career, the throttle drives away, and one press of Back then leaves the site.
  - `e2e/keys.spec.ts`: the keyboard controls (number keys, arrows, Escape, holding the brake to drive away, letters matched by position, Enter left to a focused link), the dock, and the links between the scene and the plain resume.
  - `e2e/lifecycle.spec.ts`: losing and restoring the WebGL context (the plain resume stands in meanwhile), and a hidden page drawing no frames.
  - `e2e/tour.spec.ts`: every route (home, both overviews, all seven stops, all six projects, contact). It waits for the status line to name the place, checks that the car is parked in the route's box, and fails on a console error, a failed request or a canvas of one flat colour.
  - `e2e/panels.spec.ts`: a stop's panel and its Previous, Next and Close; the career overview's links; focus moving to the heading and back to the dock for a keyboard user; every project's repository and live-page links; the projects overview; the contact card's two links and no others.
  - `e2e/click.spec.ts`: a click on a bay opens a project, and a drag that starts on one does not.
