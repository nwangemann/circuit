import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sync } from './sync-content.mjs';

function tree(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'sync-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

describe('sync', () => {
  it('copies, deletes what the source no longer has, and leaves the rest alone', () => {
    const source = tree({
      'src/content/resume.ts': 'new',
      'src/content/added.ts': 'added',
      'public/screenshots/a/1.png': 'png',
    });
    const target = tree({
      'src/content/resume.ts': 'old',
      'src/content/gone.ts': 'gone',
      'public/screenshots/a/1.png': 'png',
      'src/core/track.ts': 'mine',
    });
    expect(sync(source, target)).toEqual([
      { kind: 'added', path: 'src/content/added.ts' },
      { kind: 'changed', path: 'src/content/resume.ts' },
      { kind: 'deleted', path: 'src/content/gone.ts' },
    ]);
    expect(readFileSync(join(target, 'src/content/resume.ts'), 'utf8')).toBe('new');
    expect(existsSync(join(target, 'src/content/gone.ts'))).toBe(false);
    expect(readFileSync(join(target, 'src/core/track.ts'), 'utf8')).toBe('mine');
    expect(sync(source, target)).toEqual([]);
  });

  it('brings a new picture, a changed one and drops one the source no longer has', () => {
    const source = tree({
      'src/content/screenshots.json': '{"a/new":{},"a/redone":{},"b/kept":{}}',
      'public/screenshots/a/new.jpg': 'new',
      'public/screenshots/a/redone.jpg': 'sharper',
      'public/screenshots/b/kept.jpg': 'kept',
    });
    const target = tree({
      'src/content/screenshots.json': '{"a/redone":{},"b/kept":{},"c/dropped":{}}',
      'public/screenshots/a/redone.jpg': 'blurry',
      'public/screenshots/b/kept.jpg': 'kept',
      'public/screenshots/c/dropped.jpg': 'dropped',
      'public/social-card.jpg': 'mine',
    });
    expect(sync(source, target)).toEqual([
      { kind: 'changed', path: 'src/content/screenshots.json' },
      { kind: 'added', path: 'public/screenshots/a/new.jpg' },
      { kind: 'changed', path: 'public/screenshots/a/redone.jpg' },
      { kind: 'deleted', path: 'public/screenshots/c/dropped.jpg' },
    ]);
    expect(readFileSync(join(target, 'public/screenshots/a/new.jpg'), 'utf8')).toBe('new');
    expect(readFileSync(join(target, 'public/screenshots/a/redone.jpg'), 'utf8')).toBe('sharper');
    expect(readFileSync(join(target, 'public/screenshots/b/kept.jpg'), 'utf8')).toBe('kept');
    expect(existsSync(join(target, 'public/screenshots/c/dropped.jpg'))).toBe(false);
    expect(readFileSync(join(target, 'public/social-card.jpg'), 'utf8')).toBe('mine');
    expect(sync(source, target)).toEqual([]);
  });
});
