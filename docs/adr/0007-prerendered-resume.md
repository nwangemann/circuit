# 7. The resume is built into the page

- Status: accepted
- Date: 2026-11-28

## Context

The plain resume is the part of the site that must always work: for a reader without JavaScript, for a search engine, for a slow connection, and for a device that cannot draw the scene. Rendering it in the browser meant none of those got anything until the script had loaded and run, and a reader without JavaScript got a one-line apology.

## Decision

- At build time a Vite plugin (`scripts/prerender.ts`) renders the app's first render to static markup with `react-dom/server` and places it inside `#root` in `index.html`. That first render is the plain resume and nothing else.
- In the browser, `src/main.tsx` takes that markup over with `hydrateRoot`. The first render in the browser is the same tree, so nothing is drawn twice and nothing flickers. The dev server sends an empty `#root` and renders into it as before.
- After that first render the page starts the scene (`src/App.tsx`): the scene's interface and the scene itself load as two further chunks, at once. When the scene has drawn its first frames, the resume fades out and is removed; the scene and its interface fade in.
- **A loading sign (amended 2026-11-28).** While the scene loads, a small row of seven lamps at the top of the page lights one lamp for each stage of the scene's start that has happened, with the words "Loading the 3D scene", so the visitor knows the page is about to change. It is part of the first render, and so of the built HTML, but hidden by default. A few lines of script in the page's `<head>`, run before the first paint, show it only when the scene is going to load: not on the plain page, and only if a WebGL 2 context can be made. With JavaScript off the script never runs. When the scene is ready, the sign says it is about to open and the lamps go out together and stay out, then the row fades out with the resume; for a visitor who is already using the resume the scene waits, and the sign offers a button that opens it; if the scene fails to start, the row is removed. It is fixed in place, so it takes no room and moves nothing, and under reduced motion the lamps hold still.
- **The hand-over (amended 2026-12-17).** The resume and the scene never show through each other: the resume fades out over 0.4 s, and the scene and its interface fade in over the next 0.4 s. When the page opens on the landing, the opening show waits at its first frame until the scene has fully faded in, 0.8 s after its first frames, so the show is seen from its start.
- **The scene is offered, not fetched, to a visitor who saves data (amended 2026-12-21).** Where the browser reports that the visitor has asked to save data, or that the connection is `2g` or `slow-2g`, the resume is the page and the scene's code, about 300 KB, is fetched only when the visitor presses the sign's button. Browsers that do not report either (Safari, Firefox) load the scene as before.
- **Nothing ahead of the resume, and the scene asked for at once (amended 2026-12-21).** The build places the stylesheet in the page itself, so the resume paints when the HTML arrives, with no second request (0.41 to 0.22 s on a slow connection). The script in the `<head>` that shows the loading sign also asks for the scene's chunks (`modulepreload`), so their download starts beside the page's own script and not after it has run; the build writes their addresses in. The scene's chunks are rendered when they arrive without `Suspense` (`src/ui/useChunk.ts`): React delays showing a suspended part for up to 0.3 s after a fallback, which on a fast connection was longer than the download.
- **The first screen is a poster (amended 2026-12-21).** The resume opens on a window-high band: the name, title and summary at its foot, over a picture of the circuit. The picture is the opening show's first frame in outline: the build projects the road and the three places through the show's starting camera (`scripts/poster.ts`) and writes the result into the page as an inline SVG ahead of `#root`, outside React's tree, so it costs the page's script nothing, needs no fetch and shows with JavaScript off. It is fitted by height and cropped at the sides, as the scene's camera is, so when the scene opens over it the two line up at every window shape and the picture holds still under the cross-fade. The facts, career, skills and contact follow below as a set page. The navigation is laid over the top of the band, so the print button, which arrives with the script, moves nothing. The printed page is unchanged: the picture and the band's height are screen-only. From here `src/ui/Resume.tsx` and its styles differ from trail's.
- The resume returns whenever the scene cannot draw: no WebGL, a chunk that failed to load, or a lost graphics context. With `?plain` the scene never loads.
- The plugin loads the page's TypeScript modules through a short-lived Vite server in middleware mode. That is Vite's own way to render on a server and needs no new dependency.
- Anything read during the first render must exist without a browser. Modules the first render imports (`App.tsx`, `Resume.tsx`, `state/visibility.ts`, the content) touch `window` and `document` only inside functions or behind a check.

## Consequences

- With JavaScript off the built page is the whole resume, styled, with working links. A test opens it that way.
- The resume is on screen as soon as the HTML arrives. The script needed before the resume becomes interactive no longer includes the dock or the panels.
- The way back to the 3D view ("3D view" in the resume's navigation) appears only once the script has run and only with `?plain`, because without a script there is no scene to go back to.
- A change that makes the first render differ between the build and the browser shows up as a hydration warning; a test fails on one.
- The `<noscript>` message is gone: the page no longer needs it.
- The page now has one small inline script. A content security policy must allow it by its hash.
