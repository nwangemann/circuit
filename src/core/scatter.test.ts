import { describe, expect, it } from 'vitest';
import { BOUNDS, COLLIDERS, onPaved } from './layout.ts';
import { MASTS, TREES, TYRE_WALL, mastSpots, treeSpots, tyreWall } from './scatter.ts';
import { TRACK_HALF_WIDTH, nearestOnTrack } from './track.ts';

const near = { index: 0, distance: 0, along: 0 };

describe('tyreWall', () => {
  const tyres = tyreWall();

  it('rings the boundary with about 830 tyres, one radius outside it', () => {
    expect(tyres.length).toBeGreaterThan(780);
    expect(tyres.length).toBeLessThan(860);
    const r = TYRE_WALL.radius;
    for (const t of tyres) {
      const onSide =
        Math.abs(t.x - (BOUNDS.minX - r)) < 1e-9 ||
        Math.abs(t.x - (BOUNDS.maxX + r)) < 1e-9 ||
        Math.abs(t.z - (BOUNDS.minZ - r)) < 1e-9 ||
        Math.abs(t.z - (BOUNDS.maxZ + r)) < 1e-9;
      expect(onSide).toBe(true);
    }
  });

  it('spaces them about 1.1 m apart, with no two in the same place', () => {
    for (let i = 0; i < tyres.length; i++) {
      const a = tyres[i]!;
      const b = tyres[(i + 1) % tyres.length]!;
      const gap = Math.hypot(a.x - b.x, a.z - b.z);
      expect(gap).toBeGreaterThan(1.05);
      expect(gap).toBeLessThan(1.15);
    }
  });

  it('makes every sixth white', () => {
    expect(tyres.filter((t) => t.white).length).toBe(Math.floor(tyres.length / 6));
    expect(tyres[5]!.white).toBe(true);
    expect(tyres[4]!.white).toBe(false);
  });
});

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

  it('turns each toward the track', () => {
    for (const m of masts) {
      const ahead = { x: m.x + Math.sin(m.facing) * 4, z: m.z + Math.cos(m.facing) * 4 };
      expect(nearestOnTrack(ahead.x, ahead.z, near).distance).toBeLessThan(
        nearestOnTrack(m.x, m.z, { ...near }).distance,
      );
    }
  });
});

describe('treeSpots', () => {
  const trees = treeSpots();

  it('places 60 on grass, 9 m from the centre line and clear of the solids', () => {
    expect(trees).toHaveLength(TREES.count);
    for (const t of trees) {
      expect(nearestOnTrack(t.x, t.z, near).distance).toBeGreaterThanOrEqual(TREES.fromTrack);
      expect(onPaved(t.x, t.z)).toBe(false);
      for (const c of COLLIDERS) {
        const d =
          c.kind === 'circle'
            ? Math.hypot(t.x - c.x, t.z - c.z) - c.r
            : Math.max(Math.abs(t.x - c.x) - c.halfX, Math.abs(t.z - c.z) - c.halfZ);
        expect(d).toBeGreaterThanOrEqual(TREES.fromThings - 1e-9);
      }
    }
  });

  it('gives the same trees for the same seed, and others for another', () => {
    expect(treeSpots(3)).toEqual(treeSpots(3));
    expect(treeSpots(3)).not.toEqual(treeSpots(4));
  });

  it('uses both greens', () => {
    expect(trees.some((t) => t.dark)).toBe(true);
    expect(trees.some((t) => !t.dark)).toBe(true);
  });
});
