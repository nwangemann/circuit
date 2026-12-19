import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { createServer, type Plugin } from 'vite';

const ROOT = '<div id="root"></div>';
/** In `index.html`'s head: where the JSON-LD `Person` goes. */
const PERSON = '<!--person-ld-->';
/** The Pages address, which the JSON-LD names as the page's URL (ADR 9). */
const HOMEPAGE = (
  JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
    homepage: string;
  }
).homepage;

/**
 * Puts the plain resume into `index.html` at build time (ADR 7). It renders the app's first
 * render, which is the resume, to static markup and places it inside `#root`; the browser then
 * shows the resume before any script runs, and without scripts at all, and React takes over
 * that markup (`hydrateRoot` in `src/main.tsx`) instead of drawing it again.
 *
 * The page's modules are TypeScript with JSX, so they are loaded through a short-lived Vite
 * server in middleware mode, the same way Vite renders on a server. Build only: the dev
 * server keeps an empty `#root` and renders in the browser.
 *
 * It also writes the JSON-LD `Person` (`src/core/person.ts`) into the head, from the resume
 * content and `package.json`'s `homepage`, so search engines read the same facts the page shows.
 */
export function prerender(): Plugin {
  return {
    name: 'circuit:prerender',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      async handler(html) {
        if (!html.includes(ROOT)) throw new Error('prerender: index.html has no empty #root');
        if (!html.includes(PERSON)) throw new Error('prerender: index.html has no person-ld mark');
        const server = await createServer({
          configFile: false,
          plugins: [react()],
          appType: 'custom',
          logLevel: 'error',
          server: { middlewareMode: true, hmr: false, ws: false },
          optimizeDeps: { noDiscovery: true, include: [] },
        });
        try {
          const entry = (await server.ssrLoadModule('/src/prerender.tsx')) as {
            renderApp: () => string;
            renderPersonLd: (homepage: string) => string;
          };
          return html
            .replace(
              PERSON,
              `<script type="application/ld+json">${entry.renderPersonLd(HOMEPAGE)}</script>`,
            )
            .replace(ROOT, `<div id="root">${entry.renderApp()}</div>`);
        } finally {
          await server.close();
        }
      },
    },
  };
}
