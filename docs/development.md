# Development

How to check, measure, deploy and maintain circuit. To run it, see the [README](../README.md#run-it).

## Debug flags

Add these to the address while developing:

- `?perf` shows draw calls and frame times.
- `?quality=off` pins the resolution.
- `?plain` shows the plain resume.

## Check it

```bash
npm run check      # types, lint, formatting, unit tests, docs, bundle size
npm run test:e2e   # the production build in headless Chromium
npm run test:pages # the build under /circuit/, as GitHub Pages serves it
npm run perf       # load times, frame work and draw calls on the GPU
```

`check` also reads the README and fails on development detail there (commands like these, CI, release steps, agent files): that belongs in this file.

## Deploy

The site is served by GitHub Pages from `.github/workflows/deploy.yml` ([ADR 9](adr/0009-pages-deploy.md)). Pushing a `v*` tag deploys that tag; a manual run of the workflow deploys the tag or commit it is given. Work on `main` does not go live by itself.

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

## Open gaps

- There is no link preview image or content security policy yet.
