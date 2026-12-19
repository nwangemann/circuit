import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { createServer, type Plugin } from 'vite';
import { contentSecurityPolicy } from '../src/core/csp.ts';

const ROOT = '<div id="root"></div>';
/** In `index.html`'s head: where the JSON-LD `Person` goes. */
const PERSON = '<!--person-ld-->';
/** In `index.html`'s head, first after the charset: where the Content Security Policy goes. */
const CSP = '<!--csp-->';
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
 *
 * Last, it writes the Content Security Policy (`src/core/csp.ts`, ADR 18) at the top of the head,
 * with the hashes of the page's own inline scripts and style attributes as served.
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
        if (!html.includes(CSP)) throw new Error('prerender: index.html has no csp mark');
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
          const page = html
            .replace(
              PERSON,
              `<script type="application/ld+json">${entry.renderPersonLd(HOMEPAGE)}</script>`,
            )
            .replace(ROOT, `<div id="root">${entry.renderApp()}</div>`);
          return page.replace(CSP, cspMeta(page));
        } finally {
          await server.close();
        }
      },
    },
  };
}

const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('base64');

/**
 * The Content Security Policy for the finished page (ADR 18), as a `<meta>` element: the hashes
 * of its inline scripts (those with no `src` and no `type`, so not the JSON-LD block, which is
 * never run) and of its style attributes, taken from the page exactly as it will be served.
 */
export function cspMeta(page: string): string {
  const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => sha256(m[1]!));
  const styles = [...new Set([...page.matchAll(/ style="([^"]*)"/g)].map((m) => m[1]!))];
  for (const style of styles) {
    // The hash is of the attribute's value as the browser reads it; escapes would change it.
    if (style.includes('&')) throw new Error(`prerender: style attribute with an escape: ${style}`);
  }
  const policy = contentSecurityPolicy({ scripts, styleAttributes: styles.map(sha256) });
  return `<meta http-equiv="Content-Security-Policy" content="${policy}" />`;
}
