# 9. Deploying to GitHub Pages

- Status: accepted
- Date: 2026-11-28

## Context

circuit is a static build: Vite, no server, the content in the bundle, no runtime API calls (ADR 6). It needs a public address so people can open it without cloning. `main` carries work between releases, so what goes live should be chosen, not every push. The sibling project solar deploys the same way (its ADR 15); this is that decision, copied.

## Options

- **GitHub Pages from a workflow.** Free for a public repository, same account as the code, no extra secrets. Serves under `/<repo>/`, so the build needs a base path. No custom headers.
- **A third-party static host** (Netlify, Cloudflare Pages, Vercel). Preview deploys and custom headers, but another account, another integration and its own terms.
- **Deploy every push to `main`.** Always fresh, but publishes work in progress.

## Decision

GitHub Pages, deployed by `.github/workflows/deploy.yml`, copied from solar:

- Pushing a `v*` tag builds that tag and deploys it. A manual run (`workflow_dispatch`) deploys the ref it is given (a tag or a commit), or the latest `v*` tag when empty.
- The build runs `npm run build -- --base "/<repo>/"`. The base is set only there, so local dev, `vite preview` and the browser tests keep `/`.
- Every asset path goes through Vite: project screenshots are requested as `import.meta.env.BASE_URL + path` (ADR 8), and `index.html`'s icon is rewritten by the build. The prerendered resume (ADR 7) is built into the same page and needs no path of its own.
- **The base path is tested.** `npm run test:pages` (`playwright.pages.config.ts`, `e2e/pages/`) builds with `--base /circuit/`, serves it on port 4180 and fails on any request outside `/circuit/` or answered with an error, while it opens the first view, a career stop, the contact card, a project's screenshots and the plain resume. CI runs it after the browser tests.
- Deep links are hash-based (`#/career/hovrtek`, ADR 4), so Pages needs no 404 fallback for routes.
- The Pages source is "GitHub Actions", set once in the repository settings.

## Consequences

- The live site is at https://nwangemann.github.io/circuit/ (`homepage` in `package.json`). Work on `main` goes live only when a tag is pushed or a manual run names it.
- A release is: move the changelog's Unreleased entries under the version, set `version` in `package.json`, tag `vX.Y.Z`, push the tag.
- A new absolute URL that skips Vite breaks under `/circuit/`; `npm run test:pages` catches it.
- Pages sets its own short cache headers; Vite's hashed file names keep updates safe. The screenshots are not hashed (`public/screenshots/`), so a changed picture can take a few minutes to reach a returning visitor.
- Pages cannot send headers, so a content security policy has to be a `<meta>` tag in `index.html`, with the hash of the inline loading script (ADR 7).
