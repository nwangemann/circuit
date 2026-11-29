# Changelog

## Unreleased

### The look

- The blue-hour sky: a teal horizon fading to deep blue, a soft glow behind the name sign, 400 slowly twinkling stars, and a light haze from 120 m that sets the far side of the circuit back. Copied from trail with this world's colours.
- The car: a small, friendly open-wheel racer in teal and pink with a yellow helmet and the monogram on its nose. Its front wheels steer, all four spin, the body leans in corners and pitches under acceleration and braking, and a brake light comes on when braking. Under reduced motion the body holds still.
- Paint and kerbs: white edge lines round the lap, a chequered start line at the gantry, a white grid slot where the car starts, a painted box at every place where the car parks, and red and white kerbs on the inside of every corner tighter than 40 m (but not across the mouth of a link road).
- The title block: the name, title, summary and headline facts over the scene when the site opens, placed clear of the car and the name sign at every window size. Once the car first moves it shrinks to the name and title in the corner.

### Places

- The garage is open: the car drives in through its front onto a paved floor, and its parking box is inside. Every place's box now faces out, away from its building.
- The layout knows which box each link parks in and which place a parked car is at; the `?perf` overlay reports it.
- The car now starts parked in the garage, nose out, and `R` returns it there. The grid slot stays on the straight.
- The session: one tested machine for parking to open a place, holding the car in a place's box while it is open (gliding between nearby places), and driving away with the throttle.
- Parking works in the browser: stopping in a place's box opens it, a button names the place while the car is in its box ("Open Career"; `Enter` and `Space` do the same from the page), and holding the throttle on a visit drives away. The car's own moves replace the address instead of adding history, so Back still leaves in one press.
- Camera stations: a resting view for every place and for the first view of the garage, each framed for the window's shape and for the panel beside or below it, and tested at sixteen window sizes.
- The camera director: the site opens on a first view of the garage, the camera swings round the car to the chase position on the first input, rests at each place's station while it is open, glides between stops and projects, and stays inside the garage while the car is in it. Reduced motion cuts.
- One keymap for every key, matched by the key's position on the keyboard: the same table drives, steps, opens, resets and navigates, and leaves text fields, scrolling panels and focused controls their own keys.
- A click or tap on the garage, a bay or the tower opens its place; a drag that starts on one does not.
- Career first: the site opens on Career at the current role, with its panel open beside the garage. The summary and headline facts are at the top of the Career overview, and at every place only the name and title sit in the corner (hidden on a phone).
- Drive replaces Home (`#/drive`, `1`, the dock): a focused mode with only a one-line key hint, the mini-map with the lap time, and the paddock's focus card. `Esc` in Drive goes back to the last place that was open; the `H` key is gone.

### Docs

- The read-me rewritten for the finished site, with screenshots and a list of known limits; a performance page; the architecture page lists every module and how the page loads.

### Proof

- Smoother first views: every shader is compiled once the scene has mounted, so nothing stalls a frame when the paddock or the tower first comes into view (the first frame went from about 62 to 20 ms). The tyre wall and the crowd use lighter shapes, and the scene holds about 61,000 triangles, from 100,000. `?perf` also reports the geometries and textures on the GPU.
- Browser tests for a page without WebGL, for keyboard-only use of every route, focus order and focus rings, reduced motion, text contrast over the scene, and a phone with touch. The contrast test found the "Plain resume" link too faint over the garage's lights; it is now nearly solid.
- `npm run perf` measures load, frame work and draw calls at every place, during moves and during a lap driven with the keys; the numbers are in `docs/performance.md` and all are inside the budgets.

### The page

- A loading sign while the scene loads: seven small lamps at the top of the page light one after another, so the change to the 3D view is expected. It shows only when the scene is really coming, and holds still under reduced motion.
- The plain resume is built into the page: it shows before any script runs and with JavaScript off. The scene loads over it and the two cross-fade when the scene has drawn its first frames.
- The resume prints in black on white, with link addresses, from the plain page or from the scene ("Print or save as PDF").
- Tab reaches the dock before the open panel.

### Extras

- Motion details: dust from the rear wheels on grass, two flags waving on the start gantry, and the tower's ring of light pulsing slowly. All still under reduced motion.
- An arrival: the camera starts high over the garage and comes down to the first view in about two seconds.
- A lap timer: cross the start line and the lap is timed; drive it round and the best of the visit is kept and shown under the mini-map.

### Finding the way

- In the paddock the project whose slice the car is in comes into focus by itself: its bay stays lit and a small see-through card names it, while driving goes on. `Enter` opens its panel.
- Everything a driver may do is on the keys, and the keys are shown on the controls: `O` and `L` open a project's or the contact card's links, the dock shows `1` to `4`, Previous and Next show the arrows, each panel says how to drive away, and a Keys button opens the list.
- A lap chart in the career panels: the circuit's outline with a marker for each stop, each a link, lit up to the open stop.
- A mini-map while driving: the circuit, the car as a dot, and the three places as links.
- Boards round the lap: seven numbered lap boards, one per career stop in order, lit up to the stop last opened and each a way to open its stop; and skill boards on the outside of the straights.

### Buildings

- The paddock: six identical open bays in an arc, each with a plinth, a ring of light and the project's title on a board over the front. A click on a bay opens its project.
- The control tower: a slim shaft with a glazed cabin, a ring of light, a blinking aerial lamp and a "Contact" board at its foot.
- Each bay shows a small moving model of its project (a sun and planets, element tiles, a box of bubbles, a globe with a river, a constellation, a golf green), copied from trail in this world's colours.

### Panels

- "About" beside "Plain resume": a dialog for other engineers with the stack, how the scene is made, what the page does not do, and the measured sizes.
- A project's panel shows up to three screenshots from the project's own README, as a strip that scrolls sideways. They are files of this site, copied from trail with the content, and load only while that panel is open.
- The career starts at the current role. Career opens on it (lap 1 of 7), Next goes back in time, and the lap chart, the lap boards, the garage's screens, the status line and the career list follow. The plain resume and the printed page list the career newest first. The content itself keeps its order.
- Contact reworked: two link buttons side by side, each with a mark, the service and its address, both in view the moment the card opens at any window size, with nothing to scroll. Focus goes to the first link.
- The career can be read over the scene: each stop has a panel (a side panel on a wide window, a bottom sheet on a phone) with its lap number, role, dates, summary, highlights, milestones and skills, and Previous, Next and Close; the career overview lists all seven. The panels and the place button load as their own chunk after the page has painted.
- Project panels with the description, tags and links to the repository and the live page, a list of the six projects at the overview, and the contact card with the GitHub and LinkedIn links.
- `?` shows a list of the keys.

### The garage

- The garage designed as the first view, and laid out in flat colours: a dark room with the name on the back wall, five screens, light strips, roof beams, start lamps on the fascia and props to the sides. Its parts are numbers in `src/core/garage.ts`.
- The garage is built: a dark room lit by strips, halos and one warm lamp; the name in lit cubes on the back wall; five screens showing the title or the current lap, the career's years, the lap chart, the skills and the projects; and seven start lamps that light up to the open stop.
- The garage's props and marks: tool cabinets, tyre stacks, a spare wing, the monogram on the fascia and the floor, and the outline of the circuit turning slowly in light over a table.
- The title block for the new first view: a card with the summary, the facts and a one-line hint, clear of the car and the name wall at every window size.

### Foundation

- A test that fails if the source, the docs or the page name anything from the real sport.
- A size check in `npm run check`: the build fails when the gzipped JavaScript passes ceilings set just above today's sizes, and prints each package's share. Copied from solar.
- Project scaffold: Vite, React, strict TypeScript, oxlint, Prettier, Vitest, Playwright, commit hooks and docs.
- Resume content as typed data (`src/content`), the same as in the sibling project trail.
- Pinned repositories fetched by `npm run pinned` into `src/content/pinned.json`.
- The monogram's letters (`src/core/monogram.ts`) and the favicon that shows them.
- The shell: the plain resume, the link scheme and its store, the dock, keyboard and gesture stepping, the status line, the WebGL fallback, the adaptive resolution governor and the `?perf` overlay, copied from trail with their tests. The palette is this world's.
- The track as pure maths (`src/core/track.ts`): the centre line, distances along the lap, the nearest point on it, the grid position and an SVG outline.
- Wall contact slides: a glancing touch turns the car along the wall and costs almost no speed, a square hit takes most of it. The simulation reports each contact so the scene can show it.
- The car's motion as pure maths: the arcade model (`src/core/car.ts`), its fixed 120 Hz step with interpolation (`src/core/sim.ts`), the ground and the solid things (`src/core/layout.ts`), and a test driver that proves the circuit can be lapped flat out (`src/core/driver.ts`).
- Driving keys and the touch stick as data (`src/core/input.ts`, `src/core/steering.ts`), copied from elemental: held keys, or the stick, become the car's throttle and steering.
- The circuit in grey boxes: the tarmac and paved ground, one box per solid thing, and the start gantry square across the start line.
- Driving: the car (a box for now) is driven with W, A, S, D or the arrows, followed by a chase camera that keeps the whole name sign in view from the grid on a phone. `R` returns to the grid, which now faces straight down the main straight.
- A touch stick for phones and tablets, shown only while driving; the perf overlay carries the car's position and speed for a browser test that drives it.
- Agent instructions, the project skill, six decision records, and the architecture and standards pages. `npm run content:diff` compares the content with trail's.
