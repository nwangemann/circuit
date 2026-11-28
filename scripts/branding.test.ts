import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Nothing from the real sport is named (docs/standards.md, "Branding"): these words appear
 * nowhere in the app's source, its public docs, the page or the read-me.
 */
const BANNED = [/formula[\s-]*(1|one)\b/i, /\bF1\b/, /grand[\s-]*prix/i];

/** Binary picture files, which hold no text to scan. */
const IMAGE = /\.(png|jpe?g|webp|gif|avif|ico)$/i;

const ROOT = new URL('../', import.meta.url);
const FOLDERS = ['src/', 'docs/', 'public/'];
const FILES = ['index.html', 'README.md', 'CHANGELOG.md'];

function filesUnder(folder: string): string[] {
  return (
    readdirSync(new URL(folder, ROOT), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => `${entry.parentPath}/${entry.name}`)
      // Pictures are compressed bytes, not words: read as text, any two-character word turns up
      // in them by chance. Their alternative text is in the read-me, which is scanned.
      .filter((path) => !IMAGE.test(path))
  );
}

describe('branding', () => {
  it('names nothing from the real sport in the source, the docs or the page', () => {
    const paths = [
      ...FOLDERS.flatMap(filesUnder),
      ...FILES.map((file) => fileURLToPath(new URL(file, ROOT))),
    ];
    expect(paths.length).toBeGreaterThan(50);
    const found = paths.flatMap((path) => {
      const text = readFileSync(path, 'utf8');
      return BANNED.filter((word) => word.test(text)).map((word) => `${path}: ${word}`);
    });
    expect(found).toEqual([]);
  });
});
