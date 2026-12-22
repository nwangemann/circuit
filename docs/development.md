# Development

How to check, measure, deploy and maintain circuit. To run it, see the [README](../README.md#run-it).

## Test hooks

Every visitor gets one experience: no address option changes what they see. These hooks exist for tests and measurement only:

- `?perf` shows draw calls and frame times; the overlay's `data-*` attributes are what the browser tests read (`data-other-along` is AI car 0's place along the lap in meters, -1 while it is not in the scene).
- `?quality=off` pins the resolution.
- `?tier=high|medium|low` forces a device tier.
- `?show=<seconds>` holds the opening show at a moment and `?cam=x,y,z,tx,ty,tz` holds the camera at a pose: both are for taking exact shots.
- `?plain` shows the plain resume (the page that works without WebGL).

An automated browser (`navigator.webdriver`) gets no AI cars and no idle view on the landing, so the browser tests are not exposed to cars crossing the road. A test or script that needs them hides the flag before the page loads: `page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))`. `CARS=on npm run perf` measures with them ([performance](performance.md)).

## Check it

```bash
npm run check      # types, lint, formatting, unit tests, docs, bundle size
npm run test:changed # only the browser tests the uncommitted change can affect
npm run test:critical # the critical browser tests: what a release must not break
npm run test:e2e   # every browser test, on the production build in headless Chromium
npm run test:pages # the build under /circuit/, as GitHub Pages serves it
npm run perf       # load times, frame work and draw calls on the GPU
```

## How the tests are laid out

The suite is deliberately small: one test for each behavior worth keeping, and no test that only restates a constant.

- **Unit tests** (`src/**/*.test.ts`, Vitest) cover the pure `src/core` logic, the content rules (unique ids, no contact details or figures, no branding in `src` and `docs`) and the scripts. A camera station is checked at three window shapes: a phone (0.46), square (1) and wide (16/9). The test driver's lap (`core/driver.test.ts`) and the timed lap (`core/lap.test.ts`) stay in full.
- **Browser tests** (`e2e/*.spec.ts`, Playwright) run against the production build. On a Mac the browser draws on the GPU, six tests at a time, and the site picks its high quality tier (medium for a phone). In CI, off a Mac or with `CPU=1` it draws on a software renderer, which is several times slower, and the site picks the low tier: use `CPU=1` for a failure seen only in CI and for a change to what the low tier draws. They cover only what a browser shows: every place loads without errors and each kind of place draws a scene, routes and history, keyboard-only use with a visible focus ring, text contrast, the plain page, no JavaScript, no WebGL, printing, reduced motion, and touch and the phone layout. One page or flow carries several related checks, so a spec loads the scene few times. The tests tagged `@critical` are the release gate: the plain page, the page without JavaScript and without WebGL, every place opening without errors, every route by keyboard alone, the keys, driving by keys and by touch, a panel opened from the keyboard, the landing, printing and a lost WebGL context. They are the tests CI runs; the others are for the area a change touches, through `test:changed`.
- `npm run perf` and `npm run test:pages` run on their own.

### Which tests run when

| When                                                           | What runs                                        | About       |
| -------------------------------------------------------------- | ------------------------------------------------ | ----------- |
| Every commit (the hook)                                        | `npm run check`                                  | 6 s         |
| A change to the interface, routes, keys, the content or a spec | `npm run test:changed`                           | under 1 min |
| A change drawn in the scene only (a model, a light, an effect) | `check` and a look at shots; no browser tests    |             |
| Before a release, and in CI for a pull request or a `v*` tag   | `npm run test:critical` and `npm run test:pages` | 30 s        |
| By hand, after a wide change or when in doubt                  | `npm run test:e2e`                               | 1 min       |

The times are on a Mac's GPU. Drawn on the CPU, the critical set takes 2 to 6 minutes and the whole suite about 10.

`test:changed` (`scripts/e2e-pick.mjs`) reads the uncommitted paths (`-- --base <ref>` adds the commits since a ref; `-- --dry` only prints the choice). A path that cannot reach the page (docs, unit tests, upkeep scripts) runs nothing; any other runs the smoke set (`smoke`, `nojs`, `fallback`) plus the specs its rules name; a change to dependencies, the build config or the build's own plugins (`scripts/prerender.ts`, `glsl-strip.ts`, `three-catalog.ts`, `three-shaders.ts`) runs every spec. A new spec, or a module a spec depends on, gets a rule there.

`check` also reads the README and fails on development detail there (commands like these, CI, release steps, agent files): that belongs in this file.

## Deploy

The site is served by GitHub Pages from `.github/workflows/deploy.yml` ([ADR 9](adr/0009-pages-deploy.md)). Pushing a `v*` tag deploys that tag; a manual run of the workflow deploys the tag or commit it is given. Work on `main` does not go live by itself.

## Refresh the projects

`src/content/repositories.json` lists the six projects, chosen and ordered by hand in trail. This updates their description, links, language and topics from GitHub, and never adds, drops or reorders one (`-- --dry` prints the result and writes nothing). Run it in trail and copy the result with `content:sync`, or the two differ:

```bash
GITHUB_TOKEN=$(gh auth token) npm run projects:refresh
```

## Compare the content with trail

The resume content is a copy of trail's. With trail checked out beside this repository:

```bash
npm run content:diff
```

No output means the two match.

## Refresh the content from trail

trail is the source of the content and the screenshots (ADR 6), so a refresh here is a copy from trail, not a second fetch. `content:sync` makes `src/content` and `public/screenshots` the same as trail's: it copies changed and new files, deletes files trail no longer has, and touches nothing else. It prints each change, or that nothing changed.

```bash
npm run content:sync              # from ../trail
npm run content:sync -- <folder>  # from a checkout elsewhere
```

On GitHub, `.github/workflows/refresh-content.yml` does the same from trail's `main`. It runs only when started by hand, from the Actions tab or with:

```bash
gh workflow run refresh-content.yml
```

When something changed it runs `npm run check` and opens a pull request from the `refresh-content` branch, with the diff stat in its body, or updates the one already open. It never pushes to `main`, and unchanged it stops there. The repository setting "Allow GitHub Actions to create and approve pull requests" (Settings, Actions, General) must be on for it to open the pull request. A pull request opened with the workflow's own token starts no other workflow, so the `check` workflow does not run on it; the refresh has already run the checks.

The screenshots are refreshed in trail, never here: trail's screenshot script, or its `refresh-projects` workflow, copies a project's new or changed README pictures into its `public/screenshots/` and writes each one's width and height to its `src/content/screenshots.json`, which `projects.ts` reads. Both arrive here with the next `content:sync` or `refresh-content` run: a new picture is added, a changed one replaced, and one trail dropped is deleted. Each picture is requested only when its panel opens, so none counts toward the JavaScript size ceilings; `screenshots.json` does.

## Retake the link-preview card

`public/social-card.jpg` (ADR 17) is the landing's last frame, retaken by hand after a visible change to the landing. With the dev server running, open `/?quality=off&show=7#/` in Playwright's Chromium on the GPU (`--use-angle=metal`) at 1200 × 630 and a device scale of 2, hide every element but the canvas, wait for the scene to settle, and screenshot. Then scale it to 1200 × 630 as JPEG: `sips -s format jpeg -s formatOptions 82 -z 630 1200 <shot>.png --out public/social-card.jpg`. `scripts/share-meta.test.ts` checks the size and the weight.

## Open gaps

- There is no link preview image or content security policy yet.
