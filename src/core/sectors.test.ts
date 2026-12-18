import { describe, expect, it } from 'vitest';
import { BAY_COUNT, PADDOCK, PAVED, bayAngle } from './layout.ts';
import { SECTORS, sectorAt, stepSector } from './sectors.ts';

const at = (angle: number, r: number): [number, number] => [
  PADDOCK.x + r * Math.cos(angle),
  PADDOCK.z + r * Math.sin(angle),
];

describe('project sectors', () => {
  it('gives every point of the pad exactly one project', () => {
    for (let a = 0; a < 360; a += 7) {
      // Up to the rim (a hair inside it: the rim itself is a rounding question).
      for (const r of [0.5, 5, 12, 20, PAVED.pad.r - 0.01]) {
        const s = stepSector(-1, ...at((a * Math.PI) / 180, r));
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThan(BAY_COUNT);
      }
    }
  });

  it('is off outside the pad: focus starts at the rim and ends 2 m beyond it', () => {
    const angle = bayAngle(2);
    expect(stepSector(-1, ...at(angle, SECTORS.enter + 0.5))).toBe(-1);
    expect(stepSector(-1, ...at(angle, SECTORS.enter - 0.5))).toBe(2);
    // Already focused, the car can touch the rim and a little more without losing it.
    expect(stepSector(2, ...at(angle, SECTORS.enter + 1.5))).toBe(2);
    expect(stepSector(2, ...at(angle, SECTORS.leave + 0.5))).toBe(-1);
  });

  it('visits the six in order on a drive round the pad, changing once at each boundary', () => {
    let focus = stepSector(-1, ...at(bayAngle(0), 15));
    const seen = [focus];
    let changes = 0;
    for (let a = bayAngle(0); a <= bayAngle(5); a += 0.002) {
      const next = stepSector(focus, ...at(a, 15));
      if (next !== focus) {
        changes++;
        seen.push(next);
        focus = next;
      }
    }
    expect(seen).toEqual([0, 1, 2, 3, 4, 5]);
    expect(changes).toBe(5);
  });

  it('splits the open side, where the link road comes in, between the two end bays', () => {
    // Straight opposite the middle of the arc is due east, +X: the link road.
    expect(sectorAt(PADDOCK.x + 20, PADDOCK.z + 2)).toBe(0);
    expect(sectorAt(PADDOCK.x + 20, PADDOCK.z - 2)).toBe(5);
  });
});
