import { describe, expect, it } from 'vitest';
import {
  BONK,
  STARS_PER_CAR,
  bonkShape,
  createBonk,
  createBonkShape,
  createStarPoints,
  startBonk,
  stepBonk,
  writeStars,
} from './bonk.ts';

const CAR_AT = { x: 0, z: 0, heading: 0, y: 0 };

describe('the bonk', () => {
  it('squashes, springs back taller, and is still once its time is up', () => {
    const b = createBonk();
    // Hit from the left (+X at heading 0), hard.
    expect(startBonk(b, 12, CAR_AT, 1, 0, true)).toBe(true);
    const shape = createBonkShape();
    stepBonk(b, 0.01);
    expect(bonkShape(b, shape).squash).toBeGreaterThan(0.2);
    expect(shape.hop).toBeGreaterThan(0);
    stepBonk(b, Math.PI / BONK.springRate - 0.01);
    expect(bonkShape(b, shape).squash).toBeLessThan(0);
    // Hit on the left, the first swing tips the top toward the right: a positive roll.
    const early = createBonk();
    startBonk(early, 12, CAR_AT, 1, 0, true);
    stepBonk(early, 0.04);
    expect(bonkShape(early, shape).roll).toBeGreaterThan(0);
    for (let i = 0; i < 200; i++) stepBonk(b, 1 / 60);
    expect(bonkShape(b, shape)).toEqual(createBonkShape());
  });

  it('ignores a gentle touch, and draws stars only while it lasts', () => {
    const b = createBonk();
    expect(startBonk(b, BONK.above / 2, CAR_AT, 1, 0, true)).toBe(false);
    const stars = createStarPoints(STARS_PER_CAR);
    startBonk(b, 12, CAR_AT, 0, -1, true);
    stepBonk(b, 0.2);
    writeStars(b, CAR_AT, stars, 0);
    expect(Array.from(stars.fade).filter((f) => f > 0).length).toBe(STARS_PER_CAR);
    stepBonk(b, BONK.length);
    writeStars(b, CAR_AT, stars, 0);
    expect(Array.from(stars.fade).every((f) => f === 0)).toBe(true);
  });
});
