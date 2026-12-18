import { describe, expect, it } from 'vitest';
import { BOUNDS } from './layout.ts';
import {
  AFTERGLOW,
  NORTH_CLEAR_DEG,
  QUARTERS,
  SKY_RADIUS,
  STARS,
  createStarfield,
  lobeReachDeg,
  moonDirections,
  quarterShare,
  skyDirection,
} from './sky.ts';
import { GRID } from './track.ts';

describe('the sky gradient', () => {
  it('fits inside the far plane of the camera (700 m), beyond the far corner of the circuit', () => {
    const corners = [
      [BOUNDS.minX, BOUNDS.minZ],
      [BOUNDS.minX, BOUNDS.maxZ],
      [BOUNDS.maxX, BOUNDS.minZ],
      [BOUNDS.maxX, BOUNDS.maxZ],
    ] as const;
    const furthest = Math.max(...corners.map(([x, z]) => Math.hypot(x - GRID.x, z - GRID.z)));
    expect(SKY_RADIUS).toBeGreaterThan(furthest);
    expect(SKY_RADIUS).toBeLessThan(700);
  });
});
describe('the stars', () => {
  const field = createStarfield();

  it('puts every star on the unit sphere, above the bright low sky', () => {
    const floor = Math.sin((STARS.minElevationDeg * Math.PI) / 180);
    for (let i = 0; i < STARS.count; i++) {
      const x = field.positions[i * 3]!;
      const y = field.positions[i * 3 + 1]!;
      const z = field.positions[i * 3 + 2]!;
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 5);
      expect(y).toBeGreaterThanOrEqual(floor - 1e-6);
    }
  });

  it('gives the same sky for the same seed, and another for another', () => {
    expect(createStarfield(50, 7)).toEqual(createStarfield(50, 7));
    expect(createStarfield(50, 7).positions).not.toEqual(createStarfield(50, 8).positions);
  });
});

const dot = (a: readonly number[], b: readonly number[]) =>
  a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

describe('the afterglow', () => {
  it('hangs the moon clear of the sunset, its dark side turned away from it', () => {
    const { moon, cut } = moonDirections();
    const sun = skyDirection(0, AFTERGLOW.lobes.at(-1)!.elevationDeg);
    expect(moon[1]).toBeGreaterThan(Math.sin((10 * Math.PI) / 180));
    expect(dot(cut, sun)).toBeLessThan(dot(moon, sun));
    const apart = (Math.acos(dot(moon, cut)) * 180) / Math.PI;
    expect(apart).toBeGreaterThan(0.5 * AFTERGLOW.moon.cutDeg);
    expect(apart).toBeLessThan(AFTERGLOW.moon.radiusDeg);
  });
});

const fromNorth = (bearingDeg: number) => Math.abs(((bearingDeg + 540) % 360) - 180);

describe('a sky for each heading', () => {
  const { west, south, east } = QUARTERS;

  it('leaves the north, and every view of the name sign, to the afterglow', () => {
    expect(fromNorth(west.bearingDeg) - lobeReachDeg(west)).toBeGreaterThanOrEqual(NORTH_CLEAR_DEG);
    for (const quarter of [south, east]) {
      expect(fromNorth(quarter.bearingDeg) - quarter.outerDeg).toBeGreaterThanOrEqual(
        NORTH_CLEAR_DEG,
      );
      for (const bearing of [0, NORTH_CLEAR_DEG, -NORTH_CLEAR_DEG]) {
        expect(quarterShare(bearing, quarter)).toBe(0);
      }
    }
  });

  it('shows all of a quarter toward its own bearing and eases out to either side', () => {
    for (const quarter of [south, east]) {
      const b = quarter.bearingDeg;
      expect(quarterShare(b, quarter)).toBe(1);
      expect(quarterShare(b + quarter.innerDeg - 1, quarter)).toBe(1);
      const mid = (quarter.innerDeg + quarter.outerDeg) / 2;
      expect(quarterShare(b + mid, quarter)).toBeGreaterThan(0);
      expect(quarterShare(b + mid, quarter)).toBeLessThan(1);
      expect(quarterShare(b - mid, quarter)).toBeCloseTo(quarterShare(b + mid, quarter), 10);
      expect(quarterShare(b + quarter.outerDeg + 1, quarter)).toBe(0);
      expect(quarterShare(b + 360, quarter)).toBeCloseTo(1, 10);
    }
  });
});
