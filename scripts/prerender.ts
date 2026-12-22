import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { createServer, type Plugin } from 'vite';
import { contentSecurityPolicy } from '../src/core/csp.ts';
import { POSTER, posterArt } from './poster.ts';

const ROOT = '<div id="root"></div>';
/** In `index.html`'s head: where the JSON-LD `Person` goes. */
const PERSON = '<!--person-ld-->';
/** In `index.html`'s head, first after the charset: where the Content Security Policy goes. */
const CSP = '<!--csp-->';
/** In `index.html`'s inline script: where the addresses of the scene's chunks go. */
const CHUNKS = '/*scene-chunks*/';
/** The lazily loaded chunks the scene needs before it can draw, by the name Vite gives them. */
const SCENE_CHUNKS = ['Scene', 'World', 'Look'];

interface BuiltChunk {
  type: 'chunk';
  fileName: string;
  name: string;
  isEntry: boolean;
  imports: string[];
}

/**
 * The files of the scene's chunks and of everything they import statically, largest need first,
 * without the page's own entry (already a `<script>`). The inline script in `index.html` asks for
 * them before the entry has run, so the scene's download starts with the page's.
 */
export function sceneChunkFiles(bundle: Record<string, { type: string }>): string[] {
  const chunks = Object.values(bundle).filter((c): c is BuiltChunk => c.type === 'chunk');
  const byFile = new Map(chunks.map((c) => [c.fileName, c]));
  const files: string[] = [];
  const add = (chunk: BuiltChunk | undefined) => {
    if (!chunk || chunk.isEntry || files.includes(chunk.fileName)) return;
    files.push(chunk.fileName);
    for (const file of chunk.imports) add(byFile.get(file));
  };
  for (const name of SCENE_CHUNKS) {
    const chunk = chunks.find((c) => c.name === name);
    if (!chunk) throw new Error(`prerender: no chunk named ${name}`);
    add(chunk);
  }
  return files;
}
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
 * It writes the addresses of the scene's chunks into the page's inline script, which asks for
 * them at once (`sceneChunkFiles`).
 *
 * It places the stylesheet in the page (`inlineStylesheet`).
 *
 * It draws the poster's picture, the circuit as the scene first shows it, into the page ahead of
 * `#root` (`scripts/poster.ts`), so the first view has it with no script and nothing to fetch.
 *
 * Last, it writes the Content Security Policy (`src/core/csp.ts`, ADR 18) at the top of the head,
 * with the hashes of the page's own inline scripts, stylesheet and style attributes as served.
 */
export function prerender(): Plugin {
  let base = '/';
  return {
    name: 'circuit:prerender',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      base = config.base;
    },
    generateBundle: {
      // After Vite has written each chunk's list of files to fetch first.
      order: 'post',
      handler(_, bundle) {
        for (const chunk of Object.values(bundle)) {
          if (chunk.type !== 'chunk') continue;
          chunk.code = withoutStylesheetDeps(chunk.code);
          if (/__vite__mapDeps=[^[]*\[[^\]]*\.css["'`]/.test(chunk.code)) {
            throw new Error(`prerender: ${chunk.fileName} still names a stylesheet`);
          }
        }
      },
    },
    transformIndexHtml: {
      order: 'post',
      async handler(source, ctx) {
        let html = source;
        if (!html.includes(CHUNKS))
          throw new Error('prerender: index.html has no scene-chunks mark');
        html = inlineStylesheet(html, ctx.bundle ?? {});
        const hrefs = sceneChunkFiles(ctx.bundle ?? {}).map((f) => JSON.stringify(base + f));
        if (!html.includes(ROOT)) throw new Error('prerender: index.html has no empty #root');
        if (!html.includes(PERSON)) throw new Error('prerender: index.html has no person-ld mark');
        if (!html.includes(CSP)) throw new Error('prerender: index.html has no csp mark');
        if (!html.includes(POSTER)) throw new Error('prerender: index.html has no poster mark');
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
            .replace(CHUNKS, hrefs.join(','))
            .replace(POSTER, posterArt)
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

/**
 * Puts the page's one stylesheet into the page itself, in place of its `<link>`: the resume can
 * then paint as soon as the HTML arrives, with no second request ahead of it. The file is
 * dropped from the build.
 */
export function inlineStylesheet(
  html: string,
  bundle: Record<string, { type: string; fileName: string; source?: string | Uint8Array }>,
): string {
  const link = /<link rel="stylesheet"[^>]*href="[^"]*?([^"/]+\.css)"[^>]*>/.exec(html);
  if (!link) throw new Error('prerender: index.html has no stylesheet link');
  const key = Object.keys(bundle).find((k) => bundle[k]!.fileName.endsWith(link[1]!));
  const asset = key === undefined ? undefined : bundle[key];
  if (key === undefined || asset?.type !== 'asset' || typeof asset.source !== 'string') {
    throw new Error(`prerender: no stylesheet ${link[1]} in the build`);
  }
  const css = asset.source.trim();
  if (css.includes('</style') || css.includes('url(')) {
    throw new Error('prerender: the stylesheet cannot be placed in the page as it is');
  }
  delete bundle[key];
  return html.replace(link[0], () => `<style>${css}</style>`);
}

/**
 * Takes stylesheets out of a chunk's list of files to fetch before a lazy import. Vite lists the
 * page's stylesheet there, and its loader fails the import when the file is missing; the
 * stylesheet is in the page (`inlineStylesheet`) and its file is gone. Each stylesheet's place in
 * the list is given to a script already in it, which the loader then skips as a repeat, so the
 * numbers that point into the list stay right.
 */
const isCss = (item: string) => /\.css["'`]$/.test(item.trim());

export function withoutStylesheetDeps(code: string): string {
  return code.replace(/(__vite__mapDeps=[^[]*\[)([^\]]*)(\])/, (_, open, list: string, close) => {
    const items = list.split(',');
    if (!items.some(isCss)) return `${open}${list}${close}`;
    const script = items.find((item) => !isCss(item));
    if (script === undefined) throw new Error('prerender: a chunk waits on stylesheets alone');
    return `${open}${items.map((item) => (isCss(item) ? script : item)).join(',')}${close}`;
  });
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
  const sheets = [...page.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => sha256(m[1]!));
  const policy = contentSecurityPolicy({
    scripts,
    styles: sheets,
    styleAttributes: styles.map(sha256),
  });
  return `<meta http-equiv="Content-Security-Policy" content="${policy}" />`;
}
