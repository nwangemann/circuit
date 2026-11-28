import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PROJECTS } from '../src/content/projects.ts';

// The screenshots the content lists (`src/content/projects.ts`) against the files in
// `public/screenshots/`, which are copied from trail with the content (ADR 8).

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));

/** The width and height in a JPEG's frame header. */
function jpegSize(bytes: Uint8Array): { width: number; height: number } {
  let at = 2;
  while (at < bytes.length) {
    const marker = bytes[at + 1]!;
    const length = (bytes[at + 2]! << 8) | bytes[at + 3]!;
    // Start-of-frame markers, baseline to progressive, but not the tables that share the range.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return {
        height: (bytes[at + 5]! << 8) | bytes[at + 6]!,
        width: (bytes[at + 7]! << 8) | bytes[at + 8]!,
      };
    }
    at += 2 + length;
  }
  throw new Error('not a JPEG with a frame header');
}

describe('project screenshots on disk', () => {
  it('are all there, at the size the content says, and small', () => {
    let total = 0;
    for (const p of PROJECTS) {
      for (const s of p.screenshots) {
        const file = `${PUBLIC}${s.src}`;
        expect(existsSync(file), s.src).toBe(true);
        const bytes = readFileSync(file);
        total += bytes.length;
        // The page reserves the picture's place from these numbers: they must be the file's.
        expect(jpegSize(bytes), s.src).toEqual({ width: s.width, height: s.height });
        expect(s.width, s.src).toBeLessThanOrEqual(1280);
        expect(s.height, s.src).toBeLessThanOrEqual(1000);
        expect(bytes.length, s.src).toBeLessThan(200 * 1024);
      }
    }
    // All of them together; a visitor only ever loads one project's.
    expect(total).toBeLessThan(1500 * 1024);
  });
});
