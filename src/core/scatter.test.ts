import { describe, expect, it } from 'vitest';
import { BOUNDS, COLLIDERS, onPaved, surfaceAt } from './layout.ts';
import {
  LAP_BOARDS,
  MASTS,
  SKILL_BOARDS,
  TREES,
  TYRE_WALL,
  boardSkills,
  lapBoardSpots,
  mastSpots,
  skillBoardSpots,
  treeSpots,
  tyreWall,
} from './scatter.ts';
import { TRACK_HALF_WIDTH, nearestOnTrack, poseAt, trackLength } from './track.ts';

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
  const laps = lapBoardSpots(7);
  const skills = skillBoardSpots(12, 7);

  it('stands seven lap boards beside the lap chart markers, in lap order, off the tarmac', () => {
    expect(laps).toHaveLength(7);
    laps.forEach((b, i) => {
      nearestOnTrack(b.x, b.z, near);
      expect(near.distance).toBeGreaterThan(TRACK_HALF_WIDTH + LAP_BOARDS.outside - 0.6);
      expect(near.distance).toBeLessThan(TRACK_HALF_WIDTH + LAP_BOARDS.outside + 0.6);
      // Within 30 m along the lap of its marker.
      const want = ((i + 0.5) / 7) * trackLength;
      const off = Math.abs(near.along - want);
      expect(Math.min(off, trackLength - off)).toBeLessThan(30);
      expect(surfaceAt(b.x, b.z)).toBe('grass');
    });
  });

  it('turns each lap board to face the cars coming toward it', () => {
    const pose = { x: 0, z: 0, heading: 0 };
    laps.forEach((b) => {
      nearestOnTrack(b.x, b.z, near);
      poseAt(near.along - 25, pose);
      // From the board, a car 25 m back along the lap is within 75° of where the face looks.
      const toCar = Math.atan2(pose.x - b.x, pose.z - b.z);
      const off = Math.atan2(Math.sin(toCar - b.facing), Math.cos(toCar - b.facing));
      expect(Math.abs(off)).toBeLessThan((75 * Math.PI) / 180);
    });
  });

  it('puts the skill boards on the straights, facing the track, clear of the lap boards', () => {
    expect(skills.length).toBeGreaterThanOrEqual(8);
    expect(skills.length).toBeLessThanOrEqual(SKILL_BOARDS.max);
    for (const b of skills) {
      nearestOnTrack(b.x, b.z, near);
      expect(near.distance).toBeGreaterThan(TRACK_HALF_WIDTH + SKILL_BOARDS.outside - 0.6);
      expect(surfaceAt(b.x, b.z)).toBe('grass');
      for (const lap of laps) {
        expect(Math.hypot(b.x - lap.x, b.z - lap.z)).toBeGreaterThanOrEqual(SKILL_BOARDS.apart);
      }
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
    for (const b of [...laps, ...skills]) {
      for (const t of things) expect(Math.hypot(b.x - t.x, b.z - t.z)).toBeGreaterThan(2);
    }
  });

  it('chooses the first skill of each group, then the rest in order, with no repeats', () => {
    const groups = [{ skills: ['a', 'b', 'c'] }, { skills: ['d', 'a'] }, { skills: [] }];
    expect(boardSkills(groups, 12)).toEqual(['a', 'd', 'b', 'c']);
    expect(boardSkills(groups, 2)).toEqual(['a', 'd']);
  });
});
