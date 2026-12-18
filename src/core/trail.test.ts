import { describe, expect, it } from 'vitest';
import { TRAIL, createTrail, stepTrail, trailFade, trailLevel } from './trail.ts';

describe('the light trail', () => {
  it('keeps a point each spacing and never more than its length', () => {
    const trail = createTrail();
    for (let i = 0; i <= 400; i++) stepTrail(trail, 0, 1, i * 0.1, i / 100);
    expect(trail.count).toBe(TRAIL.points);
    // The head is the lamp; the point behind it is less than one spacing back.
    expect(trail.xyz[2]).toBeCloseTo(40);
    expect(trail.xyz[2]! - trail.xyz[5]!).toBeLessThan(TRAIL.spacing + 0.11);
    expect(trail.born[0]).toBeGreaterThan(trail.born[TRAIL.points - 1]!);
  });

  it('starts again when the car is put somewhere else', () => {
    const trail = createTrail();
    for (let i = 0; i < 50; i++) stepTrail(trail, 0, 1, i * 0.5, i / 60);
    stepTrail(trail, 200, 1, 0, 1);
    expect(trail.count).toBe(1);
  });

  it('shows only at speed and fades with age', () => {
    expect(trailLevel(-10)).toBe(0);
    expect(trailLevel(TRAIL.from)).toBe(0);
    expect(trailLevel(TRAIL.full)).toBe(1);
    expect(trailFade(0)).toBe(1);
    expect(trailFade(TRAIL.life)).toBe(0);
  });
});
