import { describe, expect, it } from 'vitest';
import { PALETTE } from './palette.ts';
import { BOUNDS } from './layout.ts';
import { FOG, GLOW, SKY_RADIUS, SKY_STOPS, STARS, createStarfield, glowDirection } from './sky.ts';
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
