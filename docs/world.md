# The world

This is the design of the scene: what is where, what each thing means, how a visitor moves, and how it looks. Positions, the track and camera stations are defined in `src/core/layout.ts` and `src/core/track.ts`; this page explains them. When the two disagree, the code is right and this page is out of date.

## The idea

Blue hour at a small race circuit. The site opens on the starting grid: the circuit's lights come on, the name lights up on the hill, and a title card offers the four places. The career is in the garage: a small, friendly open-wheel race car stands in it, nose out, under the visitor's name in light, between screens that show the career, the projects and the skills. Drive (or the first touch of the throttle) lets the visitor drive wherever they like. On a hill beyond the first corner the name stands again in giant lit letters, a landmark from most of the lap. The resume is laid out as places to drive to:

| Space    | Place                                  | What it holds                         | Link                                    |
| -------- | -------------------------------------- | ------------------------------------- | --------------------------------------- |
| Drive    | The circuit, from the garage           | The lap time and a mini-map           | `#/drive`                               |
| Career   | The garage beside the main straight    | Summary, facts, seven stops as laps   | `#/career`, `#/career/<stop id>`        |
| Projects | The paddock: six bays in an arc        | The six repositories pinned on GitHub | `#/projects`, `#/projects/<repository>` |
| Contact  | The control tower inside the far sweep | GitHub and LinkedIn links             | `#/contact`                             |

A bare address (`#/`, or one this site does not know) opens the landing, the default view, without adding an entry to the history. The car waits on the starting grid, and for the first seven seconds a show plays (`core/overture.ts`): the floodlights on the road light as a pulse of light runs once round the circuit, a swarm of 261 points of light lifts off the circuit behind the pulse and hangs over it as a ribbon, streams to the hill and gathers as the monogram, then drops into the name, each point into one cube, which lights as it lands; the paddock's bays, the tower's ring and the garage come on, the gantry's seven lamps light one by one and go out together, and the camera comes down from high over the circuit to rest low behind the car, looking up the main straight at the name. As the lamps go out five fireworks burst over the name in the car's colours, mirrored in the wet straight, and fall away over the next three seconds. The title card rises as they burst: the name and title, a link to the current role, and the four places, each with its key. Any key, press or scroll skips the show; with reduced motion it does not play and the card is there at once. The dock's Home button plays it again from the start from any space: the view goes back to the landing, the car is put back on the grid, and the card rises with the show as it did the first time. Pointing at or focusing a place on the card turns the view toward it. Escape goes from a place to Drive and from Drive to the landing; holding the throttle on the landing starts the drive from the grid.

The links are the same as in the sibling project trail, apart from Drive, and so is the content. Only the picture differs.

Nothing in the scene copies a real series, team, circuit, car or sponsor. The car is a generic open-wheel racer. Where a real circuit would carry sponsor names, this one carries the visitor's own: the monogram made from the initials of `PROFILE.name`, the name itself, and skill names from `SKILLS` on the trackside boards.

## Most recent first

One rule decides every default: **whatever is shown or focused first is the most recent, most relevant experience.** The laps themselves run with time, so the current role is the last lap, and the visit starts there (ADR 10).

- **Laps are counted in time.** Lap 1 is the first role of the career and lap 7 the current one. The status line counts the same way ("stop 7 of 7").
- **The site opens on the landing,** whose title card links to the current role. Career opens at lap 7 of 7.
- **Career opens at the current role.** The dock, the `2` key, the mini-map, a click on the garage and parking in it all open the current role's panel. Previous goes back in time; Next is off at the last lap. The list of all seven is one level up (`Esc`).
- **The lap chart** follows the laps: the first marker after the start line is lap 1, the first role, and driving a lap passes the career in order and ends at the current role. At the current role all seven start lamps are lit.
- **The garage's screens:** away from Career the centre screen shows the title with the current role's organisation and dates; the career screen's ticks run from the first role's year to the current one's.
- **Lists keep the current role at the top:** the Career overview's list, the plain resume and the printed page list the career newest first. The plain resume holds the career, skills and contact; the pinned projects are shown only in the scene.
- The content itself (`src/content`) is oldest first, the same as in trail, and that is the lap order (`LAP_ORDER` and `entryRoute` in `src/state/known.ts`).

## Map

One unit is one metre. +Y is up. A heading is an angle in radians: 0 faces +Z and it grows toward +X, so forward is `(sin h, cos h)` and it is also the `rotation.y` of a model built facing +Z. Seen from above, with −Z at the top:

```text
                         ▓▓▓  N A T H A N  ▓▓▓        the name sign, on a hill
                         ▓▓ W A N G E M A N N ▓▓       (66, −128), faces +Z
   ─────────────────────────── boundary z = −108 ───────────────────────────
                    ╭──────────── top straight ───────────╮
              ╭─────╯ (10, −92)                 (50, −86) ╰──╮
        ╭─────╯ (−28, −74)                                    │ (70, −58)
        │ (−48, −42)        ⬡ ⬡ ⬡                             │
   ╭────╯               ⬡  paddock  ══ link road ═════════════╡      ┌────────┐
   │ (−80, −22)         ⬡ ⬡ (18, −28)                         │ apron│ garage │
   │                                                    main  │  ▭   │ career │
   │ (−96, 10)  ◉ tower                         grand-  straight     └────────┘
   │            (−72, 12)                       stand  ║  │ ═ start line z = 30
   ╰────╮                                              ║  │ ▲ the grid slot; the car
        │ (−80, 44)   ╭──╮ (−14, 40)                      │   starts in the garage
        ╰─────────────╯  ╰───╮ (10, 50)                ╭──╯ (70, 40)
           (−46, 56)         ╰────────╮ (34, 78)  ╭────╯
                                      ╰───────────╯ (60, 74)
```

The picture is schematic; trust `core/track.ts` and `core/layout.ts`.

- **The track** is a closed loop through fifteen control points (`TRACK_POINTS`), smoothed with a Catmull-Rom curve and sampled 40 times per span. It is 11 m wide and about 569 m round. The two tightest corners have a radius of 13.5 m at the centre line, measured over the few metres either side of the apex; at the apex itself the curve pinches to about 10 m for a moment. It is driven in the order of the points: down the main straight toward the sign, left at the top, round the far sweep, and back through the infield.
- **Paved ground** is the track plus the garage apron and the garage's own floor, the link road, the paddock pad, and the tower's pad and link (`PAVED` in `layout.ts`). Everything else inside the boundary is grass.
- **The boundary** is a rectangle, x from −125 to 125 and z from −108 to 100, lined with a tyre wall. The name sign and its hill are outside it: something to look at, not to reach.
- **The ground is flat.** The wet road mirrors the scene about one plane, so there are no hills inside the boundary, and every work, station and sightline is sited for flat ground (ADR 13).
- **The works** (the gate, boost strips, tunnel, monogram, fins, field, career tower, wall of skills and jump) are on the lap and in its infield; where each is, and how big, is in "Around the lap" below.

## Moving

There are two modes, and the address decides which.

**Drive (`#/drive`).** A focused mode: no panel is open, and the only things over the scene are a one-line key hint, the mini-map with the lap time, and the paddock's focus card. The visitor steers the car. It can go anywhere inside the boundary: grass is slower than tarmac and nothing damages the car. A glancing touch on a building or the tyre wall slides the car along it and costs almost no speed; the squarer the hit, the more speed it takes, and driving straight in stops the car. Pale smoke at the point of contact shows it: a thin trail while scraping, a burst for a hit. On grass the rear wheels throw up a little dust.

**Visiting (any other link).** The car is parked at that place, the camera moves in close, and a panel shows the content. The car takes no steering.

Getting from one to the other:

- **Which way the lap goes.** Two white arrows are painted on the ground in front of the garage: one on the apron that leaves the garage's opening and turns right, and one on the main straight beside the apron pointing down it, toward the name sign. Both are the first thing ahead of the car as it drives out.
- **Drive up and stop.** Each place owns an area: the garage's floor (the car drives in through its open front), the paddock pad, and the forecourt round the tower. A white line painted on the ground runs round each one: a rectangle on the garage's floor, a ring just inside the edge of the pad, and a ring round the tower. While the car is in an area, a button names the place ("Open Career"). Pressing it, or standing still anywhere in the area for 0.8 s, opens the place, and the car glides to the place's parking spot, which is not marked outside the garage, and turns to face out: from any heading it ends nose out, so holding the throttle always drives straight clear. In the garage a white ring on the floor shows where it will stand. In the paddock the middle opens the projects overview and anywhere else the project in focus. Slowing or creeping through an area opens nothing.
- **In the paddock, driving is enough.** The pad is six slices, one a bay. While the car is on it, the project whose slice it is in is in focus: its bay stays lit, the others step back, and a small see-through card names it. Driving goes on. `Enter` opens that project's panel; `O` and `L` open its repository and its live page. While the place button shows, `Enter` is the button's, and only the button shows the key.
- **Or open a place directly.** The dock, the number keys, the mini-map and any link open a place directly. The car is put in that place's parking spot, facing out, away from the building, so that accelerating drives clear of it: it glides if it is near, and is simply placed there if it is far.
- **Leaving a place.** Close, Escape from an overview, Drive, or accelerating away. The car is where it was parked, and driving resumes.
- **Leaving Drive.** Escape goes back to the last place that was open (the default view, if the visit started in Drive); the dock and the number keys open any other.
- An area that has just been left does not open again until the car has moved 6 m from where it was, or gone out of it and come back.

The address is the single source of truth for which place is open (`core/route.ts`). Every control changes the route; the car, the camera and the panels follow it. The car's position while driving is not in the address: a reload starts with the car parked in the garage.

### The car

Arcade handling, written as pure maths in `core/car.ts` and stepped 120 times a second whatever the frame rate, so it behaves the same on every screen.

- Top speed 26 m/s on tarmac, 11 m/s on grass, 7 m/s in reverse.
- It turns in a circle whose radius grows with speed (4.5 m when crawling, about 20 m at top speed), so it is nimble in the paddock and has to be placed with a little care through the tightest corners. A lap takes about 23 seconds flat out.
- There is no damage, no spinning out and no way to get stuck: `R` puts the car back in the garage.
- There are three jumps: one on the short straight of the south loop, one on the main straight just before the grid, straight after a boost strip, and one on the main straight just past the start line. A slow car rolls over its ramp. At 14 m/s or more the car leaves the lip and is in the air for up to about 0.7 seconds, a little over a metre up at top speed: it flies straight, with no steering, throttle or brake until it lands, and the body squashes for a moment as it does. The camera rises a little with it. The second jump is taken at boost speed, so the flight is longer, 0.85 s and about 27 m, and the car lands on the main straight just past the start line, before the third ramp, which it meets at that speed (about 0.85 s and 30 m in the air, down well before the first corner). Under reduced motion the ramp is flat paint and the car stays on the road.
- There are two boost strips: one where the top straight begins, and one on the main straight just before the second jump, so the car meets that ramp still boosted. Driving over it lifts the top speed on tarmac by 30%, to about 34 m/s, for two seconds after the car leaves it; the car still has to accelerate into it, and the extra speed then comes off gradually. The camera drops back with the speed and its view widens by 6° while the boost lasts (not under reduced motion). The corners after it can still be taken flat out.

### The AI cars

Four AI cars, the same model as the visitor's in their own liveries (orange with violet trim; acid yellow with plum; ultraviolet with glowing chartreuse trim; raspberry-magenta with glowing gold), with white helmets and no monogram, lap the circuit on their own. Each drives the same motion as the visitor's car, steered by a rule (`core/pace.ts`) instead of a path, so it takes the boost strips and the ramps as the visitor's car does and its brake light shows. It drives a fast line, wide into each bend and at the apex inside, and alone laps in about 21 seconds; the four differ by a few per cent in top speed, cornering and braking. AI cars race one another: behind another AI car, a car keeps to its line 9 m back plus a third of a second of its speed, and a faster one closes to 5 m, pulls into a lane 3.2 m from the centre line, on the inside of the next bend, and tries to pass, while the car ahead takes the other lane and holds it. Not alongside within 5 s, or alongside 2 s without gaining, it drops back and waits longer before each next try. Their speeds differ by only a few per cent, so most attempts end with the attacker dropping back and passes are rare. Within 40 m of a ramp nobody races, and a car in a lane takes the ramp below take-off speed. They race at their own pace, not the visitor's: the visitor's car, and the camera while the camera is lower than 4 m, are things to pass. An AI car takes the line with most room past it and keeps its speed while that line has room; it brakes only when no line has room. If the visitor's car touches one, the visitor's car is pushed clear and loses only the speed at which they were closing; the AI car is never moved.

For the opening show they stand on four painted slots behind the visitor's car, in two staggered columns 26 to 50 m back, behind the boost strip and the ramp. They set off one after another from 0.8 s after the camera arrives at its resting view, 0.3 s apart, and come past the visitor's car a few seconds later. A skipped show, or a page opened anywhere else, lets them go from the slots at once; the Home button's replay puts them back. Under reduced motion there are none. They have no timing and no text. `?others=0` to `?others=4` in the address chooses how many (`?other=on` means four, `?other=off` none); without it there are four, except in an automated browser. The reasons are in [ADR 14](adr/0014-the-other-car.md), [ADR 15](adr/0015-a-grid-of-five.md) and [ADR 16](adr/0016-the-ai-cars-race.md).

When the two cars touch, both react like cartoon cars: each hops, its body squashes and springs back and wobbles away from the side that was hit, and a yellow star bursts where they touched with four small stars flung from it. After a hard touch three stars circle each driver's helmet for about a second and a half. The reaction grows with how fast the cars closed; a gentle touch gives none. Under reduced motion there are no AI cars and so no reaction.

### Controls

| Input                                                         | Driving                                                                         | Visiting                                                                                |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `W` / `↑`                                                     | Accelerate                                                                      | Held for a quarter of a second: drive away (Drive)                                      |
| `S` / `↓`                                                     | Brake, then reverse                                                             | The same: reverse out                                                                   |
| `A` `D` / `←` `→`                                             | Steer                                                                           | Previous / next stop or project                                                         |
| `Enter` or `Space`                                            | Open the place whose area the car is in, or the project in focus in the paddock | —                                                                                       |
| `O` / `L`                                                     | The focused project's repository / live page                                    | The first / second link in the panel (repository and live page, or GitHub and LinkedIn) |
| `R`                                                           | Back to the garage                                                              | —                                                                                       |
| Dock, `1` `2` `3` `4`                                         | Drive, Career, Projects, Contact                                                | The same                                                                                |
| Dock's Home                                                   | Play the opening show again; the car ends on the grid                           | The same                                                                                |
| `Esc`                                                         | Back to the last place open                                                     | Up one level: item → its space → Drive                                                  |
| `?`                                                           | The key list                                                                    | The key list                                                                            |
| Touch: a thumb stick                                          | Left and right steer; up accelerates, down brakes and reverses                  | Swipe left or right for next or previous                                                |
| Scroll wheel, trackpad                                        | —                                                                               | Next / previous, one step per gesture                                                   |
| Click or tap a building, a bay, the tower, a year on the road | Opens it                                                                        | Opens it                                                                                |
| Browser Back                                                  | The previous place                                                              | The previous place                                                                      |

Career stops at both ends (lap 1, the first role, and lap 7, the current one); the step that has nowhere to go is off. Projects wrap round. `2` and the dock's Career open the current role.

## Camera

- **The opening:** on the landing the camera holds high over the circuit, then comes down one curve to the resting view in the show's seven seconds (`core/overture.ts`); the resting view is low behind the car on the grid. Skipping, or reduced motion, goes straight to it. The camera is at rest from 6.2 s, so the fireworks over the name, which keep falling until 9 s, are seen from the resting view: five bursts well inside the frame on a wide window and on a phone, above the name and clear of the title card.
- **The arrival:** when a link opens Career or Drive directly, the camera starts high over the apron, looking down at the garage, and comes down to the first view in about two seconds. On Career it comes down to the open stop's station instead; a link to a project or to contact opens at that place, and reduced motion starts without the arrival.
- **The first view:** in Drive, until the visitor first steers or accelerates, the camera rests at the garage's opening, looking in at the car and the name wall.
- **Driving:** a chase camera behind and above the car (`core/chase.ts`). It follows the car's heading a little lazily, so a turn swings the view rather than snapping it, and it drops back as the car gains speed. On a portrait phone it sits higher and further back. While the car is inside the garage the camera stays inside too, within the walls and under the roof.
- **Visiting:** a fixed **station** for the route (`stationFor` in `layout.ts`), which frames a subject of a set width and height in the part of the window the panel leaves free, so a phone and a wide monitor see the same things. Stepping from one stop or project to the next glides.
- **Between the two** the camera swings round the car (`core/director.ts`): about a second when both views are on the same side of it, up to about three when it has to come all the way round. With `prefers-reduced-motion` it cuts, the chase camera follows stiffly with no lag, and idle motion is stilled.

| Route                         | Stands                                                       | Subject                                                         |
| ----------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------- |
| The landing                   | Low, behind the car on the grid                              | The car and the main straight, with the name on the hill beyond |
| Drive, before the first input | At the garage's opening, low (out on the apron on a phone)   | The car nose-on, with the name wall behind it                   |
| Drive, driving                | Behind the car (chase)                                       | The car and the road ahead                                      |
| Career overview               | Out over the apron, raised                                   | The whole garage front: the car, the screens, the start lamps   |
| A career stop                 | Low and closer, square on                                    | The car, the centre screen behind it and the start lamps above  |
| Projects overview             | High over the link road, east of the pad                     | All six bays                                                    |
| A project                     | Past the parked car's nose, toward the middle of the paddock | The car and that bay behind it                                  |
| Contact                       | East of the tower, low                                       | The car and the tower, to its top                               |

## Interface over the scene

DOM elements, so they are sharp, selectable and readable by a screen reader:

- **Title card (landing):** the name and title, a link to the current role and the dock, bottom left on a wide window and across the lower third on a phone. It rises as the show ends.
- **Dock:** four links, bottom centre; the current space has `aria-current="page"`. On the landing the title card holds it. After them, once the scene is drawing and motion is allowed, a Home button (a house icon, with its label on a wide window) goes back to the landing and plays the opening show again. On a phone-width or short window the dock's key caps are hidden.
- **Title block (places):** the name and the title, small, in the top left corner. Hidden on a phone, where the garage wall carries the name. The summary and the headline facts from `PROFILE` are at the top of the Career overview.
- **Drive hint:** in Drive, one line in the top left corner: the driving keys, `R` for the garage, `Esc` back, and `?` for the key list (on a narrow window, only the driving keys and `?`; on touch, "Drag to drive, or open a section below.").
- **Place button:** shows while the car is in a place's area: "Open Career".
- **Focus card:** while driving in the paddock, the project whose slice the car is in: bay number, title, description and its keys. See-through, and it never takes the keyboard.
- **Keys on the controls:** every control that has a key shows it (the dock's `1` to `4`, Previous and Next, the links' `O` and `L`, `Enter` on the place button), and each panel says how to drive away. A touch-only screen shows none.
- **Panel:** an `<aside>` styled as a pit-wall display. A career stop shows "Lap n of 7", role, organisation, dates, the growth sentence, highlights, milestones and skills, and a **lap chart**: the outline of the circuit with seven markers, the reached ones lit; each marker is a link to its stop. A project shows title, description, up to three screenshots from its README, tags, and "Repository" and "Live page" links. Previous, Next and Close buttons.
- **Contact card:** name, title and the two links from `PROFILE.links` as buttons side by side, always both in view with nothing to scroll.
- **Mini-map:** in Drive, the circuit's outline in a corner with the car as a dot, each AI car as a smaller dot in its own body colour while it is in the scene, and the three places as links.
- **Lap time:** under the mini-map once the car has crossed the start line: the lap in hand and the best of this visit. A lap counts only if it is driven round the circuit; opening a place or returning to the garage ends the lap in hand. Nothing is stored.
- **About:** a button beside the plain resume link that opens a dialog about the site itself: what it is built with, how, and what it measures.
- **Plain resume link:** always available (`?plain`).
- **Status line:** a visually hidden `aria-live="polite"` line that says where the visitor is after each move.

## The objects

Everything is built in code from simple shapes. No model, texture or font files. Chunky, rounded, toy-like proportions; flat shading; bright colour on dark ground.

- **The car:** a short, wide open-wheel racer with oversized tyres, a pointed nose, front and rear wings, side pods, and a large round helmet in the cockpit. The front wheels turn with the steering, all four spin, the body leans a little in corners, and the car carries its own lights: a red bar under the rear wing and a small red light on the gearbox, which brighten under braking and breathe softly at rest; lit edges in the trim colour down the rear wing's end plates; and a faint glow in its own colour on the road beneath it. Above 8 m/s, two short, soft trails of light hang behind the visitor's car from the rear wing, brighter with speed and wider on a boost strip. It wears the monogram on its nose. Colours are the livery colours of the palette.
- **The name sign:** `PROFILE.name` in two lines of block letters about 6 m tall, each letter a 5 × 7 grid of lit cubes (`core/glyphs.ts`), standing on posts along the crest of a hill. A band of brighter light sweeps across it every few seconds. It is what the car faces on arrival, and it can be seen from most of the circuit.
- **The garage (Career, and the first view):** a wide, open-fronted pit garage that the car starts in and can drive back into. Outside it is pale; inside it is dark, so that its lights read as light. On the back wall the visitor's name stands in two lines of lit cubes, with a wide screen under it and two smaller screens either side. The screens show real content only: the title (or, at a career stop, the lap number, the organisation and the years), the career as seven ticks with their years, the circuit's outline with seven lap markers, the skills, and the six project titles. Strips of light run along the foot of the walls, under the four roof beams and round the opening, each with a soft halo, and one warm lamp lights the room from the middle. To the sides, clear of the centre lane the car drives along, stand two tool cabinets, stacked tyres, a spare front wing on a stand, and a table over which the outline of the circuit turns slowly as a loop of light. Above the opening is a row of seven round lamps, lit up to the current stop like start lights, and the monogram is at both ends of the fascia and on the floor. Its parts are in `core/garage.ts`.
- **The garage crew:** three small figures, 1.05 m tall and shorter than the car, in pale overalls with a teal, pink or yellow helmet and a dark visor, and no faces or marks. While the car stands in its box (within 0.4 m of the ring's centre, turned to its heading, and nearly still for 0.6 s) they work round it: one turns a rear wheel and then checks the back, one goes from wheel to wheel with a wheel gun, one checks the front wing and turns a front wheel with a tablet in hand. Otherwise they stand at the walls, and hop on the spot facing the car when it moves quickly within 25 m. They are not solid and never come within 1.6 m of the car's centre, and a click on one falls through to the garage. Under reduced motion they stand still at the walls. Each has a soft blob shadow, as the car does. Their motion is `core/crew.ts`; `Crew.tsx` draws it.
- **The paddock (Projects):** six identical open bays in an arc, dark inside like the garage, each with the project's title on a board over the front and, on a plinth ringed with light, the same small model the project has in trail (a sun with planets for solar, element tiles for elemental, and so on; a lit crate for a repository with no model). Identical bays, lighting and camera distance, so no project is favoured.
- **The control tower (Contact):** a slim tower with a glazed cabin, a ring of light under the cabin and an aerial whose red lamp blinks every two seconds (steady under reduced motion); "Contact" on a board at its foot, facing the parked car.
- **Around the lap:** red and white kerbs on the inside of corners, a start line and gantry with the monogram and two flags, a grandstand with a crowd of coloured dots, floodlight masts, low trees (54 of them, kept 6 m clear of the works), and a tyre wall at the boundary. On the lap itself are the works below, each placed so that a car driving the lap's way sees it from the road (ADR 13). Everything here is unlit light or paint, lit by the look, and none of it has a collider within 3 m of the tarmac: the career tower is the only solid work, 22 m from it.

### The works on the lap

Where each is, in lap order from the start line. Fractions are the share of the lap (`core/layout.ts`); a lap is about 569 m.

| Work           | Where                                                                                                                | Size                                                       | Solid                    |
| -------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------ |
| Gate           | Over the track 9 m before the start line                                                                             | 14 m tall, opening 15 m wide                               | No                       |
| Boost strips   | Where the top straight begins, 0.235, and before the second jump, 0.945                                              | The road's width, 6 m                                      | No                       |
| Tunnel         | Over the top straight, 0.225 to 0.30                                                                                 | 26 frames, 7.5 m tall, legs 2 m outside the tarmac         | No                       |
| Monogram       | North-west lawn, seen from 0.34 (105 m off)                                                                          | Initials 12 m tall in 70 bars spread over 30 m             | No                       |
| Fins           | Outside the far sweep, two rows 66 m and 71 m from (−46.3, 11)                                                       | 56 blades a row, 12 m tall                                 | No                       |
| Field          | Infield, centre (−29, −5)                                                                                            | 56 m across; 600, 300 or 150 stalks 2 to 7 m tall          | No                       |
| Career tower   | South-west corner, (−110, 66)                                                                                        | Seven slabs, 24.6 m tall, 6 m square at the foot to 12 m   | Yes, one box 12 m square |
| Wall of skills | Outside the last corner, (46, 95), facing the track                                                                  | 30 m wide, 13.5 m high, 2 m capitals, 1.5 m off the ground | No                       |
| Jump ramps     | The south loop's short straight, 0.81, the main straight before the grid, 0.966, and just past the start line, 0.036 | 5 m long, a lip 0.4 m high, 11 m wide                      | No                       |

- **The gate** stands 9 m before the start line: a dark portal carrying a sculpture in lit cubes like the name's, a chain of two-armed spirals. The largest is in the middle of the lintel; each one beside it is a smaller copy that winds the other way, in smaller cubes, and the chain runs out along the lintel and down both legs until the spirals are too small to draw, cooling from the name's warm white to teal. A band of light runs out along the chain every six seconds (not under reduced motion), and a thin line of teal light goes round the opening. It rises out of the ground as the visitor leaves the landing.
- **The monogram** is an anamorphic picture: the initials cut into 70 upright lit bars that hang on thin dark posts at different depths. From most of the lap they are scattered strokes; coming along the top straight they draw together, and for about a second and a half before the bend toward the tower they line up into the letters.
- **The fins** are thin lit blades, the front row teal and the back row cream. The back row shows through the gaps of the front one in bands, and the bands run along the rows while the car moves and stand still when it stops.
- **The jump.** The ramp is a dark wedge with three teal arrowheads on its slope pointing the way of the lap and a line of light along the lip. The third ramp, just past the start line, stands within the landing view's last frame, a little way up the road behind the car on the grid. The car's shadow stays on the road under a jump and its image in the wet tarmac falls away below it.
- **The boost strips** are each three pink arrowheads painted on the road.
- **The tunnel** makes the top straight a corridor of nested squares of thin teal light, about 2.5 m apart, that the road and the boost arrows run clear through. Each frame idles dim and flares as the car passes under it, then falls back in about 0.6 s; under reduced motion all hold one steady level. It ends before the monogram's read begins.
- **The field** lies beside the long diagonal and the run down to the tower and is seen across the road from them. Each stalk is a thin lit teal blade, brighter at its tip. A ring of light runs out from each car every four seconds, and stalks within 4 m of a car lean away from the nearer one, up to 35°, so a car driven into the field leaves a parted lane; under reduced motion the stalks stand still and evenly lit.
- **The career tower** stands where the car points as it leaves the far sweep. Its seven dark slabs, one for each year of the software career from 2020 at the ground up to 2026 at the top, are 3 m thick with 0.6 m of air between them; each is 1 m wider than the one below and turned 12° from it, so the stack twists as it rises. A line of teal light runs round the top and bottom edge of every slab, and the slab's year is set in lit cubes on the face that looks toward the run in. A slab lights fully once a role from its year has been opened. The slabs that reach past its box are over 10 m up. Like the gate it is away while the landing is up and rises as the visitor leaves it.
- **The wall of skills** is one tall poster on four thin dark posts carrying up to five lines of the skills in cream letters, in the order of the resume, centred. The languages and frameworks group is left off: the wall shows the work, not the tools. A name is always whole: one too long for a line (over 20 letters at 1.5 m a letter) is left out, and names that do not fit five lines are left off from the end. It is seen over the grass from the run into the last corner and its mirror image lies in the wet road.
- **The works wake up with the visit** (`core/works.ts`): the gate, the tunnel, the monogram, the field, the fins and every tower slab starts at 0.45 of its light, and come up with what the visitor does, 0.25 for a completed lap and 0.30 × the roles opened ÷ 7, so 1 after a lap with all seven roles opened; a slab is at full as soon as its own role has been opened. Nothing is stored: a reload starts again. When a lap is completed a pulse of 0.5 more light runs round the works in the order of the lap, reaching each at its place along the lap × 2.5 s, staying 0.5 s, eased in and out over 0.15 s; it is over by 3.2 s. Under reduced motion every work gets it at once, eased over 0.3 s, for 1 s. A best lap does nothing more.

## Look

- **Sky:** deep blue above, fading to teal at the horizon, brightest behind the name sign; stars overhead (`core/sky.ts`). On the lit tiers it is an afterglow: violet, rose and ember light along the horizon behind the sign, thin streaks of cloud that catch it, a crescent moon and more stars. The other three headings each have a sky of their own, so a lap turns through four: a cold, pale band of glow low in the west, with a second, far larger moon in it, a full cream disc that the top straight drives toward (the sky is a picture, not an almanac); slow curtains of aurora in teal and violet in the south, which stand still under reduced motion; and in the east the darkest sky, with the most stars, down to the horizon. None of the three reaches the view toward the name sign.
- **Ground:** dark green grass, near-black tarmac, white edge lines, bright kerbs. All the tarmac is wet, the whole lap and every paved place: it mirrors the sky, the name, the lamps and the car, stretched into streaks toward the viewer. The grass is wet too, in its own way: it is mown in stripes 7 m wide, uneven in tone from patch to patch, darker for about 2 m beside the tarmac, and at a low angle it takes a pale sheen from the sky, with a drop of dew glinting here and there under the floodlights. It mirrors nothing. The road answers the car: a faint teal light runs along both edge lines the way the lap is driven, as short streaks with a bright head and a tail behind, starting once the visitor first drives; and the kerb blocks beside the moving car brighten and fade again behind it. Under reduced motion the streaks stand still and the kerbs do not change. The air is lit too: a faint cone under each floodlight with motes turning in it, the garage's light spilling across the apron, and low mist drifting over the ground.
- **Light:** a cool hemisphere light and one soft directional "floodlight" from above the grandstand, and one warm lamp inside the garage. No shadow maps: a soft dark disc under the car is enough.
- **Glow:** the sign, lamps, screens and floodlights are unlit emissive colours with soft additive halos. On the lit tiers they also bleed light: the scene is drawn through a bloom pass, a gentle tone curve and a vignette (`core/look.ts`).
- **Colour:** sRGB output and no tone mapping in the renderer, so every surface shows the colour the palette gives it; the lit tiers' output pass leaves colours unchanged up to a threshold and eases only the brightest. All colours are in `core/palette.ts`.
- **The opening's lights:** two sets of additive points of light, each one draw call, mounted only while the show plays and freed when it ends, so driving and the places draw exactly what they drew before. The swarm is 261 points, one for each cube of the name; each is moved in the vertex shader from the show's clock and warms from cool to warm as it forms the name. The volley is five shells of sparks in the car's teal, its pink, the helmet's yellow and the kerbs' white, with a short trail behind each spark; it has 4000 points on the high tier, 2000 on the medium and 1000 on the low (fewer sparks to a shell). Nothing flashes: at most three bursts fall in any second and no burst fills more than a quarter of the frame. With reduced motion, or opening on another place, none of it is mounted, and a skip removes it at once.
- **The works' light:** each work is unlit light or paint, so it bleeds in the bloom and has its mirror image in the wet tarmac. Their brightness follows the visit (`core/works.ts`, above). Under reduced motion nothing along the lap animates: the tunnel holds one level, the field's stalks stand still, the gate's band and the fins' bands rest, and the ramp is flat paint.
- **Fog:** a little haze in the horizon colour from 120 m, so the far side of the circuit sits back.

## Quality

- What is drawn comes in three tiers, chosen once when the page loads from what the browser reports (`core/quality.ts`, `state/tier.ts`). Low, for a software renderer or none reported, has no glow, mirror or lit air and draws the grass flat. Medium, for a touch device or one with at most 4 GB of memory or 4 cores, has them, with the mirror at 0.35 of the screen's size, no motes or mist, and mown stripes without dew. High has the lot, with the mirror at 0.5. The places, the controls, the works on the track and the landing's show are the same on all three. `?tier=high`, `?tier=medium` or `?tier=low` chooses by hand. See ADR 12.
- Resolution adapts to frame rate within a tier (`core/quality.ts`).
- The simulation runs at a fixed 120 steps a second and the picture is interpolated between steps, so motion is smooth at any refresh rate.
- If WebGL cannot start, or the context is lost and does not come back, the plain resume is shown instead.
- The frame loop stops while the tab is hidden.

## Tone

The theme is in the visuals. All text is plain and professional: the labels are "Career", "Projects" and "Contact", and a career stop is "Lap 3 of 7", nothing more colourful. No racing slang, no jokes in copy, no real brands, and no alcohol or tobacco marks of the kind real racing carries.
