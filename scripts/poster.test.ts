import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { posterArt } from './poster.ts';

describe('the poster picture', () => {
  const art = posterArt();

  it('is one inline picture with nothing to run, style or fetch', () => {
    expect(art.startsWith('<svg class="poster-art"')).toBe(true);
    expect(art).toContain('aria-hidden="true"');
    expect(art).not.toMatch(/<script| style=|href=|url\((?!#)/);
  });

  it('draws the road and the three places, and stays small', () => {
    expect(art.match(/<path /g)).toHaveLength(4);
    expect(art).not.toContain('NaN');
    expect(gzipSync(art).length).toBeLessThan(3072);
  });
});
