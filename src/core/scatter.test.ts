import { describe, expect, it } from 'vitest';
import { BOUNDS, COLLIDERS, FIELD, onPaved, surfaceAt } from './layout.ts';
import {
  MASTS,
  SKILL_BOARDS,
  TREES,
  TYRE_WALL,
  boardSkills,
  fieldSpots,
  mastSpots,
  skillBoardSpots,
  treeSpots,
  tyreWall,
} from './scatter.ts';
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

describe('the boards', () => {
  const skills = skillBoardSpots(12);

  it('puts the skill boards on the straights, facing the track', () => {
    expect(skills.length).toBeGreaterThanOrEqual(8);
    expect(skills.length).toBeLessThanOrEqual(SKILL_BOARDS.max);
    for (const b of skills) {
      nearestOnTrack(b.x, b.z, near);
      expect(near.distance).toBeGreaterThan(TRACK_HALF_WIDTH + SKILL_BOARDS.outside - 0.6);
      expect(surfaceAt(b.x, b.z)).toBe('grass');
      // One step along its facing brings it nearer the track.
      const fx = b.x + Math.sin(b.facing);
      const fz = b.z + Math.cos(b.facing);
      const before = near.distance;
      expect(nearestOnTrack(fx, fz, near).distance).toBeLessThan(before);
    }
    for (const a of skills) {
      for (const b of skills) {
        if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(5);
      }
    }
  });

  it('keeps every board off the masts and the trees', () => {
    const things = [...mastSpots(), ...treeSpots()];
    for (const b of skills) {
      for (const t of things) expect(Math.hypot(b.x - t.x, b.z - t.z)).toBeGreaterThan(2);
    }
  });

  it('chooses the first skill of each group, then the rest in order, with no repeats', () => {
    const groups = [{ skills: ['a', 'b', 'c'] }, { skills: ['d', 'a'] }, { skills: [] }];
    expect(boardSkills(groups, 12)).toEqual(['a', 'd', 'b', 'c']);
    expect(boardSkills(groups, 2)).toEqual(['a', 'd']);
  });
});

describe('the field', () => {
  const stalks = fieldSpots(600);

  it('has as many stalks as asked for, at each tier’s count', () => {
    for (const n of [600, 300, 150]) expect(fieldSpots(n)).toHaveLength(n);
  });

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
