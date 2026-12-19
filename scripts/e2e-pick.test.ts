import { describe, expect, it } from 'vitest';
import { pick } from './e2e-pick.mjs';

describe('pick', () => {
  it('runs nothing for docs, dev notes and unit tests', () => {
    expect(pick(['docs/world.md', 'dev/plan.md', 'src/core/car.test.ts'])).toBeNull();
  });
  it('runs the smoke set and the specs a path points to', () => {
    expect(pick(['src/scene/Car.tsx'])).toEqual(['fallback', 'nojs', 'smoke']);
    expect(pick(['src/ui/Dock.tsx', 'e2e/print.spec.ts'])).toEqual([
      'a11y',
      'fallback',
      'focus',
      'keys',
      'nojs',
      'print',
      'smoke',
    ]);
  });
  it('runs everything when the build changes', () => {
    expect(pick(['package.json'])).toBe('all');
  });
});
