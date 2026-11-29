import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PALETTE, type PaletteKey } from '../src/core/palette.ts';

// The stylesheet repeats the interface colours as custom properties (CSS cannot import the
// palette). This keeps the two in step: every colour property is a palette colour by name.

const css = readFileSync(join(import.meta.dirname, '..', 'src', 'index.css'), 'utf8');
const root = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')));
const camel = (kebab: string) => kebab.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

describe('index.css', () => {
  const colours = [...root.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6});/gi)];

  it('declares the interface colours', () => {
    expect(colours.length).toBeGreaterThanOrEqual(7);
  });

  it.each(colours.map(([, name, hex]) => [name!, hex!]))(
    '--%s matches the palette',
    (name, hex) => {
      const key = camel(name) as PaletteKey;
      expect(PALETTE[key]).toBeDefined();
      expect(hex.toLowerCase()).toBe(PALETTE[key].toLowerCase());
    },
  );
});
