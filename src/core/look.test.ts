import { describe, expect, it } from 'vitest';
import { LOOK, shoulder, vignetteAt } from './look.ts';

describe('shoulder', () => {
  it('leaves colours up to the knee unchanged', () => {
    for (const x of [0, 0.1, 0.3, LOOK.knee]) expect(shoulder(x)).toBe(x);
  });
  it('rises all the way, without a step at the knee, and never reaches 1', () => {
    let last = shoulder(LOOK.knee);
    expect(shoulder(LOOK.knee + 1e-6) - last).toBeLessThan(2e-6);
    for (let x = LOOK.knee + 0.05; x < 12; x += 0.05) {
      const y = shoulder(x);
      expect(y).toBeGreaterThan(last);
      expect(y).toBeLessThan(1);
      last = y;
    }
  });
  it('keeps a boosted colour apart from white', () => {
    expect(shoulder(LOOK.boost)).toBeGreaterThan(0.95);
    expect(shoulder(0.05 * LOOK.boost)).toBeLessThan(0.2);
  });
});

describe('vignetteAt', () => {
  it('keeps the middle whole and darkens only toward the corners', () => {
    expect(vignetteAt(0)).toBe(1);
    expect(vignetteAt(LOOK.vignetteFrom)).toBe(1);
    expect(vignetteAt(0.71)).toBeLessThan(1);
    expect(vignetteAt(2)).toBeCloseTo(1 - LOOK.vignette);
  });
});
