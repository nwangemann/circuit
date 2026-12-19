import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PROFILE } from '../src/content/resume.ts';
import { PALETTE } from '../src/core/palette.ts';

// Link previews (ADR 9, copied from trail): index.html carries Open Graph and Twitter tags
// whose URLs are the Pages address in package.json, the card they name is bundled at the size
// they state, and the build has a place to write the JSON-LD Person.

const ROOT = join(import.meta.dirname, '..');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { homepage: string };

function meta(attr: 'property' | 'name', key: string): string | undefined {
  const re = new RegExp(`<meta\\s+${attr}="${key}"\\s+content="([^"]*)"`);
  return re.exec(html.replace(/\s+/g, ' '))?.[1];
}

/** Width and height from a JPEG's SOF0 or SOF2 marker. */
function jpegSize(buf: Buffer): { width: number; height: number } {
  let i = 2;
  while (i < buf.length) {
    const marker = buf.readUInt16BE(i);
    const length = buf.readUInt16BE(i + 2);
    if (marker === 0xffc0 || marker === 0xffc2) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + length;
  }
  throw new Error('no SOF marker');
}

describe('link previews', () => {
  it('names the page, its address and a large card', () => {
    expect(meta('property', 'og:title')).toBe(`${PROFILE.name} — ${PROFILE.title}`);
    expect(html).toContain(`<title>${PROFILE.name} — ${PROFILE.title}</title>`);
    expect(meta('property', 'og:description')?.length).toBeGreaterThan(50);
    expect(meta('property', 'og:url')).toBe(pkg.homepage);
    expect(html).toContain(`<link rel="canonical" href="${pkg.homepage}" />`);
    expect(meta('name', 'twitter:card')).toBe('summary_large_image');
    expect(meta('name', 'theme-color')).toBe(PALETTE.panel);
  });

  it('points at a card that is bundled, at the stated size and under 300 KB', () => {
    const image = meta('property', 'og:image');
    expect(image?.startsWith(pkg.homepage)).toBe(true);
    const file = join(ROOT, 'public', image!.slice(pkg.homepage.length));
    const buf = readFileSync(file);
    expect(jpegSize(buf)).toEqual({
      width: Number(meta('property', 'og:image:width')),
      height: Number(meta('property', 'og:image:height')),
    });
    expect(statSync(file).size).toBeLessThan(300_000);
    expect(meta('property', 'og:image:alt')?.length).toBeGreaterThan(20);
  });

  it('leaves a place for the build to write the JSON-LD Person', () => {
    expect(html).toContain('<!--person-ld-->');
  });

  it('leaves a place for the Content Security Policy first after the charset', () => {
    expect(html.replace(/\s+/g, ' ')).toContain('<meta charset="UTF-8" /> <!--csp-->');
  });
});
