import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const CATALOG = fileURLToPath(new URL('../src/scene/threeCatalog.ts', import.meta.url));

/** React Three Fiber's own modules, whose `import * as THREE from 'three'` is redirected. */
const R3F = /[\\/]node_modules[\\/]@react-three[\\/]fiber[\\/]/;

/**
 * Points React Three Fiber's `three` import at `src/scene/threeCatalog.ts` in the production
 * build. R3F registers the whole `three` namespace as its JSX catalog, so without this every
 * three export ships. Every other importer still gets the real `three`. Build only: the dev
 * server pre-bundles R3F and keeps the full namespace (ADR 3).
 */
export function threeCatalog(): Plugin {
  return {
    name: 'circuit:three-catalog',
    apply: 'build',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === 'three' && importer && R3F.test(importer)) return CATALOG;
      return null;
    },
  };
}
