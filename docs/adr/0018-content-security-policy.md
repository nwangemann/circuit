# 18. A Content Security Policy written by the build

- Status: accepted
- Date: 2026-12-18

## Context

The site makes no runtime API calls and loads nothing from other hosts. A Content Security Policy makes that a rule the browser enforces: if a dependency or a later change tried to load a script, a style or an image from elsewhere, or to run injected code, the browser would refuse it. GitHub Pages (ADR 9) sets no response headers, so the policy has to be in the page as a `<meta http-equiv>` element. trail has the same policy (its ADR 8); this is a copy of it, adapted.

One part of the built page is inline: the short script in `index.html` that, before the first paint, marks the page as loading the scene. The prerendered resume (ADR 7) has no style attributes.

## Options

- **Allow `'unsafe-inline'`.** Simple, but it lets any injected script run, which removes most of the value.
- **Move the inline script into a file.** No hash needed, but it would wait for another request, and running before the first paint is the point of it.
- **A nonce.** Needs a server to make a new one per response; a static page cannot.
- **Hashes computed by the build.** The page names exactly the inline code the build wrote.

## Decision

Hashes, computed at build time. The prerender (`scripts/prerender.ts`) finishes the page, then hashes each inline script that runs (not the JSON-LD block of ADR 17, which is data) and each distinct style attribute, and writes the policy at the top of the head in place of `<!--csp-->`. The policy is built by `contentSecurityPolicy` in `src/core/csp.ts` (unit-tested):

```
default-src 'self'; script-src 'self' 'sha256-…'; style-src 'self'; img-src 'self';
connect-src 'self'; font-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'
```

- **The stylesheet (amended 2026-12-21).** The build places the page's stylesheet in the page as one `<style>` element (ADR 7), and names it in `style-src` by its hash, as it does the inline script. No other inline style is allowed.
- No `data:` or `blob:` images and no `worker-src`: the page has no worker, and the scene draws its textures on canvases in memory, which a policy does not restrict.
- Should a style attribute appear in the built page, the build names it by hash with `'unsafe-hashes'`, which allows only those attributes, not inline styles in general. Styles React sets after loading go through the DOM style API, which a policy does not restrict.
- `frame-ancestors`, `report-uri` and `sandbox` are left out: a meta policy ignores them, and the browser warns in the console if they are there.
- Development is unaffected: the dev server serves `index.html` without the policy, since Vite's own client injects inline code.

## Consequences

- The browser tests run with the policy in force. The tour records any violation (`securitypolicyviolation`) at every place, and a test does the same for the plain page and the About dialog. A hash that did not match would stop the loading sign, which `e2e/loader.spec.ts` would catch.
- Tests cannot add a `<style>` element or load a `data:` image into the page. They hide elements through each element's `style`, and decode screenshots with `createImageBitmap` from bytes.
- A new inline script or style attribute in the built page is picked up and hashed by the build. Loading anything from another host needs a change here first.
