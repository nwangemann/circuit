# circuit

An interactive 3D resume. A small cartoon race circuit at blue hour that the visitor drives round in a generic open-wheel car: the career is a garage beside the main straight, six pinned projects are bays in the paddock, and contact details are at the control tower.

> Status: scaffold. The page shows the name and title only. The resume content, the tooling and the design are in place; the scene is not built yet.

## What it will be

- **Home:** the car on the grid, facing the name in lit letters beyond the first corner. Drive anywhere.
- **Career:** the garage, with seven stops shown as laps 1 to 7.
- **Projects:** the six repositories pinned on GitHub, one per paddock bay.
- **Contact:** the control tower, with links to GitHub and LinkedIn.

Every place will have a link (`#/career/hovrtek`, `#/projects/solar`) and can be opened without driving, and the same content will be available as a plain page for screen readers and for devices without WebGL.

Nothing in the scene copies a real racing series, team, circuit, car or sponsor.

## Stack

- three.js through React Three Fiber, with no helper libraries
- React 19 for the interface; plain TypeScript for content and logic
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

## Docs

- [The world: map, spaces, controls and look](docs/world.md)
- [Dependencies](docs/dependencies.md)
- [Data sources](docs/data-sources.md)
- [How it was built with an AI agent](docs/ai-workflow.md)

## Licence

MIT. Third-party data and assets are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
