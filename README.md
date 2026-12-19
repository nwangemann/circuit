# circuit

An interactive 3D resume for the browser. A small cartoon race circuit at blue hour that the visitor drives round in a generic open-wheel car, among four cars that race on their own: the site opens with a short show of lights on the starting grid and a title card, the career is a lit garage under the visitor's name, the six projects pinned on GitHub are bays in the paddock, and contact details are at the control tower. The career, skills and contact are always there as a plain page, which is what loads first and what prints.

**Live:** https://nwangemann.github.io/circuit/

![The first view: the car on the starting grid under the gantry, the name in lit letters on the hill beyond a wet road, and the title card with the four places](docs/images/home.png)

## What is in it

- **The opening:** the circuit's lights come on one after another and the name lights up on the hill, then a title card offers the four places. Any key or a scroll skips it, and with reduced motion it is not played.
- **Career:** the garage, with the car parked nose out under the name. A summary and headline facts, then seven stops shown as laps 1 to 7 in the order they happened, opening at lap 7, the current role, with a lap chart, a panel for each stop, start lamps that light up to the open stop, and seven numbered boards round the lap.
- **Drive:** the panels close and the car can be driven anywhere, with only a key hint, a mini-map and the lap time on screen. Four other cars, each in its own bright colours, set off from the grid behind you after the opening show, lap the circuit on their own on a racing line, run side by side and now and then pass one another, and drive round you.
- **Showcase Lap:** the dock's button (or `G`) drives the car once round the circuit by itself, with the camera cutting between shots of the work on the way and a card naming each role. Any key stops it. After a while without input the landing also turns to watch the other cars.
- **Skies:** each stop of the career has its own sky, from a gold dusk at the first to the blue hour at the current role, with a first light once all the work along the lap has woken. Light rain falls through the floodlights, rings spread on the wet road and the car throws spray.
- **Sound:** off until you switch it on (the Sound button, or `M`): an engine that rises with speed, and soft notes as the car passes the work along the lap.
- **Projects:** the six repositories pinned on GitHub, one per paddock bay, each with a small moving model and a panel with its screenshots and links.
- **Contact:** the control tower, with links to GitHub and LinkedIn.

| Driving                                                                                                                                  | The career                                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| ![The car driving round a bend of the circuit, with the name on the hill beyond and the mini-map in the corner](docs/images/driving.png) | ![The garage from the apron, with the career overview: the summary, the headline facts and the lap chart](docs/images/career.png) |

| A project                                                                                                                       | Contact                                                                                    | On a phone                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| ![The car parked before a bay that holds a small model of the solar system, with the project's panel](docs/images/projects.png) | ![The car parked before the control tower, with the contact card](docs/images/contact.png) | ![The first view on a phone: the grid above, and the name, the title and the dock in a sheet below](docs/images/phone.png) |

## How to get about

- **Drive:** `1` or the dock's Drive, then `W` `A` `S` `D` or the arrows (holding the throttle at a place does the same), or drag on a touch screen for a thumb stick. `R` puts the car back in the garage. Nothing damages the car and it cannot get stuck. Cross the start line and the lap is timed; the best of the visit is kept. `Esc` goes back to the last place that was open.
- **Open a place by driving:** come to a stop anywhere on its ground (inside the garage, on the paddock pad, or on the forecourt round the tower), or press the button that appears there (or `Enter`). In the paddock the project whose slice of the pad the car is in comes into focus by itself, and `Enter` opens it.
- **Showcase Lap and sound:** `G` starts or stops the lap, `M` switches sound on or off.
- **See the opening again:** the dock's Home button goes back to the landing, plays the show again and leaves the car on the grid (not with reduced motion).
- **Or without driving:** the dock (Drive, Career, Projects, Contact), the keys `1`–`4`, a click on a building, a bay, the tower or a year painted on the road, the mini-map, or the place's link. The car is parked there for you.
- **At a place:** the arrows or `A` / `D` step to the next stop or project (so does a scroll or a swipe), `Esc` goes up a level, and holding the throttle drives away. `O` and `L` open the links on screen. `?` lists the keys, and every control shows its key.
- Every place has a link, such as `#/career/hovrtek` or `#/projects/solar`, and the browser's Back button works.
- "Plain resume" (or `?plain`) shows the resume as an ordinary page, with a button to print it or save it as a PDF. "About" says how the site is made.

## How it is made

- **Everything in the scene is built in code** from boxes, cylinders and cones, with text drawn onto canvases. No models, textures or fonts are downloaded, and the page makes no requests to other services. The one thing it loads later is a project's own screenshots, from this site, when that project's panel is open. There are no trackers.
- **The car's handling is a small arcade model written here**, pure TypeScript stepped 120 times a second, so it drives the same on every screen. A test driver laps the circuit at full throttle to prove the track and the handling fit each other. No physics engine.
- **The resume is in the HTML.** It is rendered into the page at build time, so it shows before any script runs and the page is the whole resume with JavaScript off. The scene loads over it and they cross-fade.
- **The address is the source of truth.** Controls change the route; the car is parked at the route's place and one camera follows: a chase camera while driving, a fixed station at each place, framed for any screen shape and kept clear of the panel.
- **It draws what the device can afford.** The glow, the wet road and the lit air come in three levels, chosen once from what the browser reports: the full look on a recent computer, a lighter one on a phone or a modest machine, and a plain one with no glow or mirror where only a software renderer is available. The places, the controls and the content are the same in all three.
- **It degrades on purpose.** Without WebGL, or if the graphics context is lost, the plain resume stands in. With reduced motion the camera cuts and the scene holds still. Every place can be reached and read by keyboard alone, without driving.
- **It is measured.** On a recent laptop a frame costs under 6 ms at the 95th percentile and the busiest moment is 209 draw calls; the scene is on screen 0.6 s after a cold load on a fast connection; all the JavaScript is 338 KB gzipped. See [performance](docs/performance.md).

This is the same resume as the sibling project trail, with the same content and the same links, shown as a different world. Nothing in the scene copies a real racing series, team, circuit, car or sponsor.

## Known limits

- Frame rate on phones has not been measured on real devices; the scene lowers its resolution when frames run slow.
- The props in the garage (cabinets, tyres, the table) and the trees are not solid: the car passes through them.
- On a phone the lap chart's markers are smaller than a thumb; Previous and Next do the same job.
- The four other cars wait out of view behind the grid during the opening show and are seen once they set off. They race at their own pace and pass close by: setting off right on their tail, or stopping on the road, can bring a bump, which costs only a little speed.
- The cards on the grandstand turn to spell the name and the lap count as the car passes, but the stand is seen at a slant from the car, so they are hard to read from there.
- Sound is off until switched on, and it is not on the plain resume page.

## Stack

- three.js through React Three Fiber, with no helper libraries
- React 19 for the interface; plain TypeScript for content, layout, routing and the car's motion
- Vite 8, TypeScript 7 (strict), oxlint, Prettier
- Vitest for unit tests, Playwright for browser tests of the production build

## Run it

Requires Node 24 or later.

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

## Docs

- [The world: map, spaces, controls and look](docs/world.md)
- [Architecture](docs/architecture.md)
- [Decisions (ADRs)](docs/adr/)
- [Standards and budgets](docs/standards.md)
- [Performance](docs/performance.md)
- [Dependencies](docs/dependencies.md)
- [Data sources](docs/data-sources.md)
- [Development: checks, deploys and upkeep](docs/development.md)
- [How it was built with an AI agent](docs/ai-workflow.md)

## Licence

MIT. Third-party data and assets are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
