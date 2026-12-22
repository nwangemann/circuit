import { describe, expect, it } from 'vitest';
import { LENS, miniature, tiltAmount } from './lens.ts';

describe('lens', () => {
  it('blurs nothing at the center and the full amount at the top edge', () => {
    expect(tiltAmount(0.5, 1)).toBe(0);
    expect(tiltAmount(1, 1)).toBeCloseTo(LENS.tilt.blur, 10);
  });

  it('counts the projects overview as a miniature, and nothing else', () => {
    expect(miniature('projects', false, 0)).toBe(true);
    expect(miniature('projects', true, 0)).toBe(false);
    expect(miniature('drive', false, 0)).toBe(false);
  });
});
