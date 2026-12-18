import { describe, expect, it } from 'vitest';
import {
  BOUNDS,
  COLLIDERS,
  FIELD,
  SOLIDS,
  onPaved,
  skillWallSpot,
  tunnelFrames,
} from './layout.ts';
import { MASTS, TREES_FROM_WORKS, fieldSpots, mastSpots, treeSpots } from './scatter.ts';
import { TRACK_HALF_WIDTH, nearestOnTrack } from './track.ts';

const near = { index: 0, distance: 0, along: 0 };

describe('mastSpots', () => {
  const masts = mastSpots();

  it('places ten, each at least 8 m beyond the track edge, off paved ground and solids', () => {
    expect(masts).toHaveLength(MASTS.count);
    for (const m of masts) {
      expect(nearestOnTrack(m.x, m.z, near).distance).toBeGreaterThanOrEqual(
        TRACK_HALF_WIDTH + MASTS.outside - 0.5,
      );
      expect(onPaved(m.x, m.z)).toBe(false);
      expect(m.x).toBeGreaterThan(BOUNDS.minX);
      expect(m.x).toBeLessThan(BOUNDS.maxX);
      expect(m.z).toBeGreaterThan(BOUNDS.minZ);
      expect(m.z).toBeLessThan(BOUNDS.maxZ);
    }
  });
});

describe('treeSpots', () => {
  it('keeps 6 m clear of the field, the career tower, the skill wall and the tunnel legs', () => {
    const clear = TREES_FROM_WORKS - 1e-9;
    const [a, b] = skillWallSpot().ends;
    const legs = tunnelFrames().flatMap((f) =>
      [-1, 1].map((side) => ({
        x: f.x - Math.cos(f.heading) * f.half * side,
        z: f.z + Math.sin(f.heading) * f.half * side,
      })),
    );
    for (const t of treeSpots()) {
      expect(Math.hypot(t.x - FIELD.x, t.z - FIELD.z)).toBeGreaterThanOrEqual(FIELD.radius + clear);
      const tower = SOLIDS.careerTower;
      expect(
        Math.hypot(
          Math.max(Math.abs(t.x - tower.x) - tower.halfX, 0),
          Math.max(Math.abs(t.z - tower.z) - tower.halfZ, 0),
        ),
      ).toBeGreaterThanOrEqual(clear);
      // Along the wall's width: the nearest point of the segment.
      const ex = b.x - a.x;
      const ez = b.z - a.z;
      const u = Math.max(
        0,
        Math.min(1, ((t.x - a.x) * ex + (t.z - a.z) * ez) / (ex * ex + ez * ez)),
      );
      expect(Math.hypot(t.x - (a.x + ex * u), t.z - (a.z + ez * u))).toBeGreaterThanOrEqual(clear);
      for (const leg of legs)
        expect(Math.hypot(t.x - leg.x, t.z - leg.z)).toBeGreaterThanOrEqual(clear);
    }
  });
});

describe('the field', () => {
  const stalks = fieldSpots(600);

  it('stands every stalk on grass inside the circle, 6 m from the tarmac’s edge', () => {
    for (const s of stalks) {
      expect(Math.hypot(s.x - FIELD.x, s.z - FIELD.z)).toBeLessThanOrEqual(FIELD.radius + 1e-9);
      expect(onPaved(s.x, s.z)).toBe(false);
      for (const c of COLLIDERS) {
        const d =
          c.kind === 'circle'
            ? Math.hypot(s.x - c.x, s.z - c.z) - c.r
            : Math.max(Math.abs(s.x - c.x) - c.halfX, Math.abs(s.z - c.z) - c.halfZ);
        expect(d).toBeGreaterThanOrEqual(FIELD.fromPaved - 1e-9);
      }
      expect(nearestOnTrack(s.x, s.z, near).distance - TRACK_HALF_WIDTH).toBeGreaterThanOrEqual(6);
      expect(s.height).toBeGreaterThanOrEqual(FIELD.minHeight);
      expect(s.height).toBeLessThanOrEqual(FIELD.maxHeight);
    }
  });

  it('keeps off every tree and mast', () => {
    const things = [...mastSpots(), ...treeSpots()];
    for (const s of stalks) {
      for (const t of things) {
        expect(Math.hypot(t.x - s.x, t.z - s.z)).toBeGreaterThanOrEqual(FIELD.fromTrees);
      }
    }
  });

  it('gives the same field for the same seed, with a smaller count as its start', () => {
    expect(fieldSpots(600)).toEqual(stalks);
    expect(fieldSpots(150)).toEqual(stalks.slice(0, 150));
  });
});
