# circuit

An interactive 3D resume. A small cartoon race circuit at blue hour that the visitor drives round in a generic open-wheel car: the career is a garage beside the main straight, six pinned projects are bays in the paddock, and contact details are at the control tower.

> Status: in development. Driving and navigation work: the site opens on the car parked in the garage, and the car can be driven out and round the whole circuit with the keys (`W` `A` `S` `D` or the arrows, `R` to return to the garage) or a touch stick. Every place opens by parking in its painted box, from the dock, the number keys, a click on its building or its link (try `#/career/hovrtek`): the car is parked there and the camera moves to it, and holding the throttle drives away. The same resume is built into the page as plain HTML: it shows before any script runs, with JavaScript off, when WebGL is missing or lost, at `?plain`, and when the page is printed. A panel shows each place's content: the career stop by stop, the six projects with their links, and the contact links. The garage, the paddock bays with their project models, and the control tower are built.

## What it will be

- **Home:** the car parked in the garage, nose out. Drive out onto the circuit, where the name stands in lit letters beyond the first corner. Drive anywhere.
- **Career:** the garage, with seven stops shown as laps 1 to 7.
- **Projects:** the six repositories pinned on GitHub, one per paddock bay.
- **Contact:** the control tower, with links to GitHub and LinkedIn.

Every place will have a link (`#/career/hovrtek`, `#/projects/solar`) and can be opened without driving: park the car in a place's painted box, or use the dock, the number keys or the link. The same content will be available as a plain page for screen readers and for devices without WebGL.

This is the same resume as the sibling project trail, with the same content and the same links, shown as a different world.

Nothing in the scene copies a real racing series, team, circuit, car or sponsor.

## Stack

- three.js through React Three Fiber, with no helper libraries: geometry is built in code and nothing is downloaded at start-up
- The car's handling is a small arcade model written here and stepped at a fixed rate; no physics engine
- React 19 for the interface; plain TypeScript for content, layout and routing
- Vite 8, TypeScript 7 (strict), oxlint, Prettier
- Vitest for unit tests, Playwright for browser tests of the production build

## Run it

Requires Node 24 or later.

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

## Check it

```bash
npm run check      # types, lint, formatting, unit tests, docs
npm run test:e2e   # production build in headless Chromium
```

## Refresh the pinned projects

```bash
GITHUB_TOKEN=$(gh auth token) npm run pinned
```

## Compare the content with trail

The resume content is a copy of trail's. With trail checked out beside this repository:

```bash
npm run content:diff
```

No output means the two match.

## Docs

- [The world: map, spaces, controls and look](docs/world.md)
- [Architecture](docs/architecture.md)
- [Decisions (ADRs)](docs/adr/)
- [Standards and budgets](docs/standards.md)
- [Dependencies](docs/dependencies.md)
- [Data sources](docs/data-sources.md)
- [How it was built with an AI agent](docs/ai-workflow.md)

## Licence

MIT. Third-party data and assets are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
