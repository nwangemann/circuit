import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { glslStrip } from './scripts/glsl-strip.ts';
import { posterInDev } from './scripts/poster.ts';
import { prerender } from './scripts/prerender.ts';
import { threeCatalogue } from './scripts/three-catalogue.ts';
import { threeShaders } from './scripts/three-shaders.ts';

export default defineConfig({
  plugins: [react(), threeCatalogue(), threeShaders(), glslStrip(), prerender(), posterInDev()],
  build: {
    // Every browser that can draw the scene supports <link rel="modulepreload">; without it the
    // lazy chunks are only fetched a little later, so the shell does not carry the polyfill.
    modulePreload: { polyfill: false },
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
});
