import { describe, expect, it } from 'vitest';
import { AIR, LOOK, WET_LOOK, shoulder, vignetteAt, wetMirror } from './look.ts';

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

describe('wetMirror', () => {
  it('mirrors least from above and most along the ground, never more than all the light', () => {
    expect(wetMirror(1)).toBe(WET_LOOK.facing);
    expect(wetMirror(0)).toBeCloseTo(WET_LOOK.facing + WET_LOOK.grazing);
    expect(wetMirror(0)).toBeLessThanOrEqual(1);
    expect(wetMirror(0.2)).toBeGreaterThan(wetMirror(0.6));
    expect(wetMirror(-1)).toBe(wetMirror(0));
  });
  it('lies between the tarmac and the paint', () => {
    expect(WET_LOOK.y).toBeGreaterThan(0.02);
    expect(WET_LOOK.y).toBeLessThan(0.03);
  });
});

describe('AIR', () => {
  it("keeps the cones off the ground and the mist under the car's wing", () => {
    // A mast is 14 m high: the cone's foot stays above the tarmac.
    expect(AIR.cone.length / Math.hypot(1, AIR.cone.lean)).toBeLessThan(14.4);
    for (const y of AIR.mist.heights) expect(y).toBeLessThan(1.25);
  });
  it('adds only a little light', () => {
    expect(AIR.cone.strength * LOOK.boost).toBeLessThan(LOOK.threshold);
    expect(AIR.mist.strength).toBeLessThan(0.15);
  });
});
