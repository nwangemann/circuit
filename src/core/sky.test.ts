import { describe, expect, it } from 'vitest';
import { PALETTE } from './palette.ts';
import { BOUNDS } from './layout.ts';
import {
  AFTERGLOW,
  FOG,
  GLOW,
  NORTH_CLEAR_DEG,
  QUARTERS,
  SKY_RADIUS,
  SKY_STOPS,
  STARS,
  createStarfield,
  glowDirection,
  lobeReachDeg,
  moonDirections,
  quarterShare,
  skyDirection,
} from './sky.ts';
import { GRID } from './track.ts';

describe('the sky gradient', () => {
  it('starts at the horizon and rises', () => {
    expect(SKY_STOPS[0]?.h).toBe(0);
    for (let i = 1; i < SKY_STOPS.length; i++) {
      expect(SKY_STOPS[i]!.h).toBeGreaterThan(SKY_STOPS[i - 1]!.h);
    }
    expect(SKY_STOPS.at(-1)!.h).toBeLessThanOrEqual(1);
  });

  it('runs through the four sky colours of the palette, teal at the horizon', () => {
    expect(SKY_STOPS.map((s) => s.colour)).toEqual(['skyHorizon', 'skyLow', 'skyMid', 'skyHigh']);
    for (const stop of SKY_STOPS) expect(PALETTE[stop.colour]).toMatch(/^#[0-9a-f]{6}$/);
  });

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

describe('the haze', () => {
  it('is in the low-sky colour and leaves the near circuit clear', () => {
    expect(FOG.colour).toBe('skyLow');
    expect(FOG.near).toBe(120);
    expect(FOG.far).toBeGreaterThan(FOG.near);
    expect(FOG.far).toBeLessThan(700);
  });
});

describe('the glow', () => {
  it('lies toward −Z, behind the sign, just below the horizon', () => {
    const [x, y, z] = glowDirection();
    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 10);
    expect(x).toBe(0);
    expect(z).toBeLessThan(-0.99);
    expect(y).toBeLessThan(0);
    expect(Math.asin(y) * (180 / Math.PI)).toBeCloseTo(GLOW.elevationDeg, 10);
  });

  it('rises with its elevation', () => {
    expect(glowDirection(10)[1]).toBeGreaterThan(glowDirection(0)[1]);
    expect(glowDirection(90)[1]).toBeCloseTo(1, 10);
  });

  it('is softer than a sunset, so the horizon stays teal', () => {
    expect(GLOW.colour).toBe('skyGlow');
    expect(GLOW.strength).toBeGreaterThan(0);
    expect(GLOW.strength).toBeLessThanOrEqual(0.5);
  });
});

describe('the stars', () => {
  const field = createStarfield();

  it('makes the asked number of stars', () => {
    expect(field.positions.length).toBe(STARS.count * 3);
    expect(field.sizes.length).toBe(STARS.count);
    expect(field.phases.length).toBe(STARS.count);
    expect(createStarfield(12).sizes.length).toBe(12);
  });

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

  it('spreads them all round the sky, not to one side', () => {
    let front = 0;
    let right = 0;
    for (let i = 0; i < STARS.count; i++) {
      if (field.positions[i * 3 + 2]! < 0) front++;
      if (field.positions[i * 3]! > 0) right++;
    }
    expect(front).toBeGreaterThan(STARS.count * 0.4);
    expect(front).toBeLessThan(STARS.count * 0.6);
    expect(right).toBeGreaterThan(STARS.count * 0.4);
    expect(right).toBeLessThan(STARS.count * 0.6);
  });

  it('keeps sizes and phases in range', () => {
    for (let i = 0; i < STARS.count; i++) {
      expect(field.sizes[i]).toBeGreaterThanOrEqual(STARS.minSize);
      expect(field.sizes[i]).toBeLessThanOrEqual(STARS.maxSize);
      expect(field.phases[i]).toBeGreaterThanOrEqual(0);
      expect(field.phases[i]).toBeLessThan(2 * Math.PI + 1e-6);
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
  it('lays each lobe of light inside the one before, strongest at the core', () => {
    const { lobes } = AFTERGLOW;
    for (let i = 1; i < lobes.length; i++) {
      expect(lobes[i]!.widthDeg).toBeLessThan(lobes[i - 1]!.widthDeg);
      expect(lobes[i]!.widthDeg * lobes[i]!.spread).toBeLessThan(
        lobes[i - 1]!.widthDeg * lobes[i - 1]!.spread,
      );
      expect(lobes[i]!.strength).toBeGreaterThan(lobes[i - 1]!.strength);
    }
    for (const lobe of lobes) {
      expect(PALETTE[lobe.colour]).toMatch(/^#[0-9a-f]{6}$/);
      expect(lobe.strength).toBeLessThanOrEqual(1);
    }
    expect(lobes[AFTERGLOW.litBy]).toBeDefined();
  });

  it('keeps the cloud low, above the horizon line', () => {
    const { clouds } = AFTERGLOW;
    expect(clouds.minElevationDeg).toBeGreaterThan(0);
    expect(clouds.maxElevationDeg).toBeGreaterThan(clouds.minElevationDeg);
    expect(clouds.maxElevationDeg).toBeLessThan(45);
  });

  it('measures bearings from the name sign toward the east', () => {
    expect(skyDirection(0, 0)).toEqual([0, 0, -1]);
    expect(skyDirection(90, 0)[0]).toBeCloseTo(1, 10);
    expect(skyDirection(0, 90)[1]).toBeCloseTo(1, 10);
  });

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

  it('faces west, south and east, a quarter apart', () => {
    expect(skyDirection(west.bearingDeg, 0)[0]).toBeCloseTo(-1, 10);
    expect(skyDirection(south.bearingDeg, 0)[2]).toBeCloseTo(1, 10);
    expect(skyDirection(east.bearingDeg, 0)[0]).toBeCloseTo(1, 10);
  });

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

  it('keeps the western band colder and fainter than the sunset, low on the horizon', () => {
    expect(west.colour).toBe('skyLight');
    expect(west.strength).toBeLessThan(AFTERGLOW.lobes.at(-1)!.strength);
    expect(west.elevationDeg).toBeLessThan(5);
  });

  it('hangs a large moon low in the west, whole above the horizon and clear of the north', () => {
    const { moon } = QUARTERS;
    expect(skyDirection(moon.bearingDeg, 0)[0]).toBeCloseTo(-1, 10);
    expect(moon.radiusDeg).toBeGreaterThan(2 * AFTERGLOW.moon.radiusDeg);
    expect(moon.elevationDeg - moon.radiusDeg).toBeGreaterThan(1);
    // The chase camera shows about the lowest 20° of sky.
    expect(moon.elevationDeg + moon.radiusDeg).toBeLessThan(15);
    expect(fromNorth(moon.bearingDeg) - moon.haloDeg).toBeGreaterThanOrEqual(NORTH_CLEAR_DEG);
    // Far from the small crescent: no view holds both.
    const apart = Math.acos(
      dot(skyDirection(moon.bearingDeg, moon.elevationDeg), moonDirections().moon),
    );
    expect((apart * 180) / Math.PI).toBeGreaterThan(100);
  });

  it('stands the aurora low enough for the chase camera, in the sign teal and the violet', () => {
    expect([south.low, south.high]).toEqual(['signCool', 'skyViolet']);
    expect(south.footDeg).toBeGreaterThan(0);
    expect(south.footDeg + south.heightDeg).toBeLessThan(25);
    expect(south.driftPeriod).toBeGreaterThanOrEqual(30);
  });

  it('adds the eastern stars after the even field, inside their quarter and low in it', () => {
    const plain = createStarfield(AFTERGLOW.stars);
    const field = createStarfield(AFTERGLOW.stars, 1, east);
    expect(field.sizes.length).toBe(AFTERGLOW.stars + east.stars);
    expect(field.positions.slice(0, AFTERGLOW.stars * 3)).toEqual(plain.positions);
    const lowest = Math.sin((east.minElevationDeg * Math.PI) / 180);
    const highest = Math.sin((east.maxElevationDeg * Math.PI) / 180);
    const edge = Math.cos((east.outerDeg * Math.PI) / 180);
    for (let i = AFTERGLOW.stars; i < field.sizes.length; i++) {
      const x = field.positions[i * 3]!;
      const y = field.positions[i * 3 + 1]!;
      const z = field.positions[i * 3 + 2]!;
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 5);
      expect(y).toBeGreaterThanOrEqual(lowest - 1e-6);
      expect(y).toBeLessThanOrEqual(highest + 1e-6);
      expect(x / Math.hypot(x, z)).toBeGreaterThanOrEqual(edge - 1e-6);
    }
    expect(east.fullElevationDeg).toBeLessThan(STARS.fullElevationDeg);
    expect(east.dark).toBeGreaterThan(0.5);
  });
});
