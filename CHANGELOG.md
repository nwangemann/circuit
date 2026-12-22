# Changelog

## 0.7.1 — 2026-12-22

- With reduced motion the scene now holds still from the start. The sky no longer fades through first light, which changed the whole picture during the first minute, and the light along the road's edges no longer fades in.
- The 3D view runs on three.js 0.188, and the tools that build the site are up to date. Nothing looks different.

## 0.7.0 — 2026-12-22

- The car turns in more quickly: the wheel answers the keys or the stick sooner, and the turning circle at speed is a little tighter.
- The camera takes more time over its moves into and out of Career, Projects and Contact, from the landing and from driving.
- The slow-motion view of the first jump is a little shorter.
- The page paints sooner, the scene arrives sooner, and it arrives without stutter. The stylesheet is part of the page, so the resume shows as soon as the HTML arrives; the scene's code is asked for at once; the scene's first frame waits until its shaders and its lit look are ready, so the page no longer stops while the scene fades in and the show starts. On a slow connection the resume paints in about a quarter of a second (from 0.41) and the scene draws in 2.4 s (from 2.65); on a fast one in 0.54 s (from 0.73); a second visit in about 0.6 s (from 0.86).
- The scene no longer takes the page from someone reading it. If you have scrolled the resume, selected text, pressed a key or moved focus while the scene loads, the resume stays and a small "The 3D view is ready" sign offers an Open button. Otherwise the sign says the 3D view is opening and its lamps go out together before the resume and the scene cross-fade; the page no longer passes through a bare background, and with reduced motion the change is a short fade, not a cut.
- The page opens on a poster: the name over the circuit drawn in outline, exactly as the 3D view first shows it, so the scene arrives as the same picture coming to light. The resume follows below it, set as a page (dates in their own column, the three facts as tiles), and still prints as plain black on white. On a phone the print link no longer pushes the page down when it appears.
- The 3D view is 19 KB smaller to download: the build leaves out the shader code of three.js materials and features the scene never draws with. Nothing looks different.
- The scene is built in steps while it loads, so a slow phone or laptop no longer stops responding for up to half a second just before the scene appears.
- A long wait says so. After four seconds the loading sign adds that the resume below is complete and ready to read; after ten it offers to keep waiting or to stay on the plain page. If the 3D view fails to load, or its start stops for thirty seconds, one line says it did not load, where before the sign simply went.
- If your browser is set to save data, or reports a very slow connection, the 3D view is not downloaded by itself: a "Load the 3D view, about 300 KB" button offers it.
- When the 3D view is ready almost at once (a return visit on a fast machine), it opens with no loading sign at all; otherwise the sign fades in after 0.4 s, where before it could flash for a few frames.
- The loading lamps show real progress: one lights for each stage of the scene's start that has happened, and the next one breathes while its stage is under way. Before, they lit on a clock, were all lit after two seconds however long the wait, and stopped for up to a second on a slow processor just as the scene's code began to run.

## 0.6.2 — 2026-12-21

- elemental's description is the longer one its repository now has.
- Each project screenshot's width and height now come from a list that trail's screenshot script writes (`src/content/screenshots.json`), copied from trail with the rest of the content. No picture changed.
- The dock fits a 375 px and a 320 px phone whose system font is wider (Linux, some Android): it ran a few pixels past both edges of the window.

## 0.6.1 — 2026-12-21

- soundscape is one of the six projects, in the first bay: a sound wave of glowing bars over a round stage, and its panel shows the picture from its README. It replaces an earlier project, whose model and screenshots are gone.
- On a phone the Projects overview shows all six bays' names; the first and the last were cut off at the edges.
- The resume text uses American spelling and DevMountain's own name, and the student stop shows its start date alone, in the Showcase Lap's card too.
- The six projects are described as selected projects, in the page's description and the README; the list no longer follows the GitHub profile's pins. `npm run projects:refresh` (before, `npm run pinned`) updates the facts about the listed projects and never changes which are listed.

## 0.6.0 — 2026-12-19

- The Showcase Lap: a button in the dock (or `G`) drives the car once round the circuit by itself, with a camera shot and a card for each stretch of the career; any input stops it.
- The landing turns to watch the other cars after 25 s without input.
- The first jump of a visit is shown in slow motion from a low camera beside the ramp, which holds a moment after the landing.
- Sound, off until switched on with the new Sound button or `M`: an engine that follows speed and keeps cycling under a steady throttle (gears that climb and change every few seconds, a sweeping tone and a breathing low octave), a whoop and a slide whistle for each jump, road noise, a note for each work passed, and a chord for each lap.
- Each stop of the career has its own sky and light, seven in all, and every visit opens with a first light and one shell of fireworks.
- The lit look gains a light tilt-shift blur on high views and streaks at the edges while boosting; the lamps and the name stay crisp.
- Rain through the floodlights, rings on the wet road and spray behind the cars.
- The Contact view stands behind the tower at the cabin's height and shows the name beyond it.
- The dock's buttons fit on a 375 px phone, and beside a place's side panel from 720 px up.
- The dock's Showcase button is now Home, with a house icon. It does what it did: back to the landing, the opening show from the start, the car on the grid.
- One experience for every visitor: the address options that changed the scene are gone (the number of other cars, and the developer views of the guided lap's shots, the idle view, the racing lines and the title card's answers). Four other cars always race.

## 0.5.0 — 2026-12-18

- The page carries a Content Security Policy: the browser loads scripts, styles, images and connections only from the site itself, and runs no inline code but the one short script the build names.
- A shared link shows a preview: the title, a short description and a picture of the circuit at the end of the opening show. Search engines also get the name, title, location, current employer and profile links as structured data, with no email address or phone number.
- The content and the projects' screenshots can be refreshed from trail, their source, by hand: `npm run content:sync` locally, or a workflow started from the Actions tab that opens a pull request when anything changed. A trimmed content test is restored, so the content matches trail's again.

## 0.4.0 — 2026-12-18

- A grid of five: four cars now race the circuit instead of one, in four liveries (orange with violet; acid yellow with plum; ultraviolet with glowing chartreuse; raspberry-magenta with glowing gold). They wait on painted slots behind the visitor's car during the opening show, set off one after another as it ends, drive a racing line (wide into a bend, at the apex inside), differ a little in pace, race one another (a faster car pulls into a lane beside the one ahead, which takes the other lane; passes are rare), and drive round the visitor's car and a low camera, at speed when there is room. They no longer hold back for the visitor. Each has its own dot on the mini-map. `?others=0` to `?others=4` chooses how many; `?other=off` removes them.
- Removed code that nothing used: eight helpers in `src/core` and the tests that covered only them.
- The car carries its own lights: a light bar under the rear wing and a light on the gearbox that brighten under braking, lit edges on the rear wing, a faint glow on the road under it, and, on the visitor's car, short, soft light trails from the rear wing at speed.

## 0.3.0 — 2026-12-18

- A Showcase button at the end of the dock plays the opening show again from anywhere and leaves the car on the grid. On a phone it shows as a play icon.
- When the two cars touch they react like cartoon cars: both hop, squash and wobble, a star bursts where they met, and after a hard touch stars circle the drivers' helmets.

## 0.2.0 — 2026-12-18

### The look

- The lit look is the site, not an option: lamps, light strips and the name bleed light (bloom), with a gentle tone curve and darker corners, an afterglow sky of violet, rose and ember light with drifting cloud, a crescent moon and a fuller field of stars, light in the air (a cone under each floodlight, motes, the garage's light on the apron and low mist), seven red start lamps under the gantry's beam, small lights that flash in the crowd, and a glossy car body that mirrors the sky.
- All the tarmac is wet: the whole lap, the paddock and the tower's forecourt mirror the sky, the lamps and the car.
- The grass is wet too: mown stripes, uneven patches of green, a pale sheen from the sky at a low angle, a few glinting drops of dew, and darker grass beside the tarmac.
- Three tiers, chosen once when the page loads from what the browser reports: high, medium for a touch device or a modest one, and low for a software renderer, which has no glow, mirror or lit air and a flat green for the grass. The places, controls and works on the track are the same on all three. `?tier=` chooses by hand.

### The landing

- The bare address opens the starting grid with a short show: the circuit's lights come on as a pulse of light runs round it, a swarm of lights lifts off the circuit behind it, hangs over it as a ribbon, gathers over the hill as the initials and drops into the name, lighting each cube as it lands, the bays, the tower's ring and the garage come on, the gantry's lamps count down, and the camera comes down to rest behind the car. As the lamps go out, five fireworks burst over the name in the car's colors, mirrored in the wet straight, and fall away over the next three seconds. A title card then offers the four places. Any key or a scroll skips it; with reduced motion it does not play. The fireworks are fewer on a modest device.

### On the track

- A second car laps the circuit on its own, the same model in orange with violet trim. It takes the boost strips and the ramps, slows for corners, gives way to the visitor's car and the camera (passing on the side, or stopping short if it cannot), and holds back a little when the visitor is close behind or ahead so they can catch it. A touch pushes the visitor's car clear and costs only the speed the two were closing at. It is not there during the opening show or under reduced motion; when the show ends it rolls in from behind the grid and passes it within a few seconds. `?other=off` removes it.
- Stopping in a place always ends with the car turned nose out in its spot, wherever it was pointing, so holding the throttle drives straight clear. A white ring on the garage floor marks where it stands.

- A jump on the short straight of the south loop: a low ramp with lit arrowheads. Above 14 m/s the car leaves its lip and flies for up to about 0.7 seconds; slower, it rolls across. Flat paint under reduced motion.
- Three small figures work in the garage: while the car stands in its box they go round it turning the wheels and checking the wing and the back, and otherwise stand at the walls, hopping when the car drives off. They keep well clear of the car and never block a click; under reduced motion they stand still.
- A second jump on the main straight just before the grid, straight after a second boost strip: the car meets its lip still boosted, flies about 0.85 seconds and about 27 m, and lands on the road just past the start line.
- A third jump on the main straight just past the start line: the car arrives at it still carrying the boost from the last one and flies about 30 m, down well before the first corner.
- A boost strip where the top straight begins: three pink arrowheads on the road. Driving over them lifts the top speed by 30% for two seconds, and the view widens a little while it lasts.
- The skills are one poster outside the last corner, 30 m wide, in 2 m letters on thin posts facing the track, in place of the low skill boards along the straights. It carries the leadership and architecture skills; languages and frameworks are in the resume.
- The works wake up as the visit goes on: the gate, tunnel, monogram, fins, field and tower start at under half their light and come up with each lap completed and each role opened (a slab is at full once a role that takes in its year has been opened). Completing a lap sends a short pulse of extra light round them in the order of the lap; under reduced motion they all brighten together for a second.
- A career tower in the south-west corner: seven dark slabs, one for each year from 2020 to 2026, stacked and twisting up to about 25 m, each with a line of light round its edges and its year in lit cubes facing the run in. It is solid.
- A gate over the track just before the start line: a dark portal 14 m tall carrying a chain of spirals in lit cubes, with a band of light running along it.
- The tunnel: 26 square frames of teal light over the top straight, each flaring as the car passes under it.
- The monogram: the initials, 12 m tall, in 70 bars hung over the north-west lawn that look scattered from most of the lap and line up into the letters for about a second and a half as the car comes along the top straight.
- The fins: two rows of tall lit blades outside the far sweep, with bands of light that run along them while the car moves.
- The field: 600 thin lit stalks (fewer on a modest device) in the infield that ring with light from the car and part as it drives through.
- Every work stands where the chase camera shows it on a desktop, a phone and a phone on its side, and the ground stays flat so the wet road mirrors it ([ADR 13](docs/adr/0013-works-and-sightlines.md)).

## 0.1.0 — 2026-12-17

The first version of the site.

### Behind a flag

- A lit look, with `?look`: lamps, light strips and the name bleed light (bloom), with a gentle tone curve and darker corners. It loads only when asked for.
- With it, an afterglow sky: violet, rose and ember light behind the name sign, drifting streaks of cloud, a crescent moon and a fuller field of stars.
- With it, wet tarmac: the main straight, the apron and the garage floor mirror the sky, the name, the lamps and the car.
- With it, light in the air: a cone under each floodlight, motes, the garage's light on the apron and low drifting mist.
- With it, seven red start lamps on a bar under the gantry's beam.
- With it, small lights that flash here and there in the crowd.
- With it, a glossy car body that mirrors the sky, and a rear light that breathes while the car is not braking.

### The world

- A small cartoon race circuit at blue hour: a teal horizon fading to deep blue, a soft glow behind the name sign, slowly twinkling stars and a light haze over the far side. White edge lines, a checkered start line under a gantry with two waving flags, red and white curbs on the tight corners, a tire wall, floodlight masts, trees and a grandstand with a crowd.
- The name of the site's owner in lit block letters on a hill past the circuit, with a band of cooler light sweeping across it.
- The car: a small, friendly open-wheel racer in teal and pink with a yellow helmet and the monogram on its nose. Its front wheels steer, all four spin, the body leans and pitches, a brake light comes on under braking, a soft shadow sits under it, dust rises from the rear wheels on grass and pale smoke where it touches a wall.
- The garage, where the site opens: a dark room lit by strips, halos and one warm lamp, the name in lit cubes on the back wall, five screens (the current lap, the career's years, the lap chart, the skills, the projects), seven start lamps that light up to the open career stop, tool cabinets, tire stacks, a spare wing, and the outline of the circuit turning slowly in light over a table.
- The paddock: six open bays in an arc, one per project pinned on GitHub, each with a small moving model of its project (a sun and planets, element tiles, a box of bubbles, a globe with a river, a constellation, a golf green, or a lit crate for a project with no model of its own) and its title on a board.
- The control tower: a slim shaft with a glazed cabin, a slowly pulsing ring of light, a blinking aerial lamp and a "Contact" board.
- Seven numbered lap boards round the circuit, one per career stop in order, so a lap ends at the current role, and skill boards along the straights.
- A white line round each place's area (the garage's floor, the paddock pad and the tower's forecourt), where stopping opens the place.
- Two painted arrows in front of the garage, one turning right off the apron and one on the main straight, show which way the lap is driven.
- An arrival: the camera starts high over the garage and comes down to the first view in about two seconds.

### Reading the resume

- Career opens first, at the current role, with its panel beside the garage. Seven stops are shown as laps 1 to 7 in the order they happened, opening at lap 7, the current role, each with its role, dates, summary, highlights, milestones and skills, and Previous, Next and Close. The overview has the summary, the headline facts and a lap chart: the circuit's outline with a marker for each stop.
- A panel for each project with up to three screenshots from its own README (loaded only while that panel is open), its description, tags and links to the repository and the live page.
- A contact card with the GitHub and LinkedIn links, both in view at any window size.
- A side panel on a wide window and a bottom sheet on a phone, framed so the camera keeps its subject in the part of the window left free.
- "About": a dialog for other engineers with the stack, how the scene is made, what the page does not do, and the measured sizes.

### Getting about

- Drive (`#/drive`, `1` or the dock): only a one-line key hint, a mini-map with the car and the three places, and the lap time. `W` `A` `S` `D` or the arrows drive, a thumb stick appears on touch screens, `R` puts the car back in the garage, and `Esc` returns to the last place that was open.
- The car's handling is an arcade model of its own, stepped 120 times a second, so it drives the same on every screen. Walls slide the car along on a glancing touch; nothing damages it and it cannot get stuck.
- A lap timer: cross the start line and drive the lap round, and the best of the visit is kept under the mini-map.
- Every place opens by standing still anywhere in its area for under a second (the garage's floor, the paddock pad, the tower's forecourt), by the button that names it, by the dock, by the keys `1` to `4`, by a click on its building or board, by the mini-map, or by its link. In the paddock the project whose slice the car is in comes into focus on a small card while driving goes on, and `Enter` opens it.
- At a place the arrows, a scroll or a swipe step to the next stop or project, `Esc` goes up a level, and holding the throttle drives away. `O` and `L` open the links on screen, every control shows its key, and `?` lists them all.
- Every place has its own address, and the browser's Back button works. Moves the car makes by itself add nothing to the history.

### The page

- The plain resume is built into the HTML: it shows before any script runs and with JavaScript off. The scene loads over it, behind a row of seven lamps that light in turn, and the two cross-fade.
- Without WebGL, or if the graphics context is lost, the plain resume stands in. With reduced motion the camera cuts and the scene holds still.
- Every place can be reached and read with the keyboard alone, with visible focus and AA text contrast over the scene.
- The resume prints in black on white, from the plain page or from the scene.
- The plain resume holds the profile, career, skills and contact; the pinned projects are shown only in the scene.
- 72 KB of gzipped JavaScript paints the resume and 305 KB is everything; a frame costs under 5 ms at the 95th percentile on a recent laptop. The scene lowers its resolution when frames run slow.

### For developers

- Vite, React 19, strict TypeScript 7, three.js through React Three Fiber, oxlint, Prettier, Vitest and Playwright, with commit hooks and a CI workflow.
- Resume content as typed data, the same as in the sibling project trail (`npm run content:diff` compares them); pinned projects fetched by `npm run pinned`.
- Unit tests for everything in `src/core`, including a test driver that laps the circuit at full throttle; browser tests of the production build for every route, the keyboard, a phone, printing, the fallbacks and contrast; `npm run perf` for load and frame times on the GPU; a size check, a branding check and a check that the stylesheet's colors match the palette.
- Deploys to GitHub Pages from a tag or a manual run, with `npm run test:pages` checking the build under its `/circuit/` base.
- Docs: the world design, architecture, nine decision records, standards and budgets, performance, dependencies and data sources.
