# 6. Content as data, copied from trail, with a plain resume alongside the scene

- Status: accepted
- Date: 2026-11-27

## Context

The resume will change, and the pinned projects change whenever the GitHub profile does. A 3D scene is invisible to screen readers and search engines and cannot run everywhere. The page should make no calls to third-party services while someone is viewing it. The sibling project trail already holds this resume as typed data, and the two sites must say the same thing.

## Decision

- All resume text lives in `src/content/resume.ts` as typed data. Components never contain resume text.
- `src/content` is copied from trail unchanged, tests included, and including fields and comments this world does not use. An edit to the resume is made in both projects.
- `npm run content:diff` compares `src/content` with `../trail/src/content`. It is run by hand before a release, not in CI, because the sibling checkout is not there in CI. No output means the two match.
- The same data renders two ways: the 3D scene, and a plain HTML resume (`src/ui/Resume.tsx`). The plain resume paints first, is what assistive technology reads, and is what a device without WebGL gets.
- Pinned projects are fetched by a script (`npm run pinned`) from GitHub's GraphQL API and committed as `src/content/pinned.json`. The browser never calls GitHub and no token is shipped. (Amended 2026-12-21, below.)
- The paddock always has six bays. What the site adds per project (title, tags, model) is keyed by repository name; an unknown repository gets a generic model and tags from its own metadata, so changing the list never breaks the page.
- Contact details shown are the public GitHub and LinkedIn profiles only. No email address and no phone number; a test guards this. Traffic and revenue figures for an employer's platform are not published; a test guards this.

## Consequences

- Updating the resume is an edit to one file in each project, checked by tests (ids, date order, steady progression) and by the comparison.
- The two copies can drift between releases. The comparison catches it; nothing prevents it.
- The facts about the projects are as fresh as the last refresh. A scheduled workflow can run the script and redeploy once the site is hosted.
- A project newly added to the list appears at once with the generic model; giving it its own model is a small, separate change.

Amended 2026-12-21: the list no longer follows the GitHub profile's pins. The site highlights six projects chosen by hand in trail's `src/content/repositories.json` (before, `pinned.json`) and copied here with the rest of the content. The script, now `npm run projects:refresh`, updates only the description, links, language and topics of the listed repositories, and never adds, drops or reorders one.
