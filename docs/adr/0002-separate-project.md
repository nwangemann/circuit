# 2. A separate project from trail

- Status: accepted
- Date: 2026-11-27

## Context

circuit shows the same resume as the sibling project trail, with the same content and the same links, as a different world: a race circuit to drive round instead of a desert camp seen through a guided camera. The two could be one site with two themes, or two repositories.

## Options

- **One repository, two worlds.** One copy of the content and the shell. A visitor who opens both worlds downloads three.js and React Three Fiber (about 195 kB gzipped) once instead of twice.
- **Two repositories, with proven files copied across.**

## Decision

A new repository. Reuse is by copying files that are proven in trail, with their tests, and adapting them.

- Frame rate is the same either way: only one world is ever on screen.
- Both worlds are built in code with no textures or models to download, so there is nothing to share at start-up except the library code, and a merged site would save that only for a visitor who opens both.
- This world needs the opposite of trail's central rule. trail has a guided camera and no free movement; here the visitor drives freely. One codebase would carry both rules and the switches between them.
- trail is not finished. Two small repositories are easier to change, and to show, than one with two moving halves.

## Consequences

- The content exists twice. `npm run content:diff` compares the two copies and is run before a release (ADR 6).
- A fix to a shared file (the route parser, the plain resume) has to be made in both projects.
- Revisit if a third themed world is wanted: at that point a shared content package and a shared scene kit start to pay for themselves.
