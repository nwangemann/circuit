import { describe, expect, it } from 'vitest';
import {
  BOUNDS,
  COLLIDERS,
  FIELD,
  SOLIDS,
  TOWER,
  dockInset,
  finSpots,
  onPaved,
  panelInset,
  skillWallSpot,
  stationFor,
  tunnelFrames,
} from './layout.ts';
import { MASTS, TREES_FROM_WORKS, fieldSpots, mastSpots, treeSpots } from './scatter.ts';
import { TOWER_PARTS } from './tower.ts';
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

/** How far a point is from the segment `a` to `b`, seen from above. */
const fromSegment = (
  x: number,
  z: number,
  a: readonly [number, number],
  b: readonly [number, number],
): number => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t));
};

/** The foot of the sight line from a contact camera to the tower, and what stands near it. */
const blockers = (eye: readonly [number, number], extra: readonly { x: number; z: number }[]) => {
  const tower = [TOWER.x, TOWER.z] as const;
  // As wide as the tower's roof, its widest part: the whole tower is seen, not only its middle.
  const half = TOWER_PARTS.roof.radius;
  const standing = [
    ...fieldSpots(600).map((p) => ({ ...p, what: 'stalk', r: FIELD.thick })),
    ...treeSpots().map((p) => ({ ...p, what: 'tree', r: 1 })),
    ...mastSpots().map((p) => ({ ...p, what: 'mast', r: 0.2 })),
    ...finSpots().map((p) => ({ ...p, what: 'fin', r: p.width / 2 })),
    ...extra.map((p) => ({ ...p, what: 'extra', r: 0 })),
    ...COLLIDERS.filter((c) => c !== SOLIDS.tower).map((c) => ({
      x: c.x,
      z: c.z,
      what: 'solid',
      r: c.kind === 'circle' ? c.r : Math.hypot(c.halfX, c.halfZ),
    })),
  ];
  return standing
    .filter((p) => fromSegment(p.x, p.z, eye, tower) < half + p.r)
    .map((p) => `${p.what} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
};

describe('the contact view', () => {
  const windows = [
    [375, 812],
    [800, 800],
    [1280, 720],
  ] as const;
  const eyes = windows.flatMap(([w, h]) =>
    [panelInset(w, h), { right: 0, bottom: 0 }].map((inset) => {
      const s = stationFor(
        { space: 'contact' },
        { aspect: w / h, projectIndex: -1, inset, dock: dockInset(h) },
      );
      return [s.position[0], s.position[2]] as const;
    }),
  );

  it('has nothing standing between its camera and the tower: no stalk, tree, mast, fin or solid', () => {
    for (const eye of eyes) expect(blockers(eye, [])).toEqual([]);
  });

  it('would be told of a stalk half way along the line', () => {
    for (const eye of eyes) {
      const mid = { x: (eye[0] + TOWER.x) / 2, z: (eye[1] + TOWER.z) / 2 };
      expect(blockers(eye, [mid])).toHaveLength(1);
    }
  });
});
