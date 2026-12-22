import type { Collider } from './car.ts';
import {
  BOUNDS,
  COLLIDERS,
  FIELD,
  PAVED,
  PLACE_BOXES,
  SOLIDS,
  skillWallSpot,
  tunnelFrames,
  type PavedShape,
} from './layout.ts';
import { seededRandom } from './sky.ts';
import {
  TRACK,
  TRACK_HALF_WIDTH,
  nearestOnTrack,
  poseAt,
  trackLength,
  type TrackNearest,
  type TrackPose,
} from './track.ts';

/**
 * Where the trackside things stand: the tires of the boundary wall, the floodlight masts and
 * the trees. Pure numbers; `scene/Trackside.tsx` draws them.
 */

export interface Spot {
  x: number;
  z: number;
}

/** The tire wall: one ring of tires round `BOUNDS`, each sixth white. */
export const TYRE_WALL = { spacing: 1.1, radius: 0.5, height: 0.9, whiteEvery: 6 } as const;

export interface Tyre extends Spot {
  white: boolean;
}

/**
 * The tires along the four sides of the boundary, about `spacing` apart, centered one radius
 * outside it so their inner faces are the edge the car stops at. Each corner has one tire.
 */
export function tyreWall(): Tyre[] {
  const r = TYRE_WALL.radius;
  const corners: Spot[] = [
    { x: BOUNDS.minX - r, z: BOUNDS.minZ - r },
    { x: BOUNDS.maxX + r, z: BOUNDS.minZ - r },
    { x: BOUNDS.maxX + r, z: BOUNDS.maxZ + r },
    { x: BOUNDS.minX - r, z: BOUNDS.maxZ + r },
  ];
  const tyres: Tyre[] = [];
  corners.forEach((from, side) => {
    const to = corners[(side + 1) % 4]!;
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const n = Math.round(length / TYRE_WALL.spacing);
    for (let k = 0; k < n; k++) {
      const t = k / n;
      tyres.push({
        x: from.x + (to.x - from.x) * t,
        z: from.z + (to.z - from.z) * t,
        white: false,
      });
    }
  });
  tyres.forEach((tyre, i) => (tyre.white = i % TYRE_WALL.whiteEvery === TYRE_WALL.whiteEvery - 1));
  return tyres;
}

/** Floodlight masts: how many, how far outside the track's edge, and their parts. */
export const MASTS = { count: 10, outside: 8, height: 14, clear: 6 } as const;

export interface Mast extends Spot {
  /** The heading from the mast toward the track, for turning its head. */
  facing: number;
}

const nearest: TrackNearest = { index: 0, distance: 0, along: 0 };
const pose: TrackPose = { x: 0, z: 0, heading: 0 };

/** +1 if the lap turns left overall (heading grows), so the infield is on the car's left. */
function loopTurn(): number {
  let total = 0;
  for (let i = 0; i < TRACK.count; i++) {
    const d = TRACK.heading[(i + 1) % TRACK.count]! - TRACK.heading[i]!;
    total += Math.atan2(Math.sin(d), Math.cos(d));
  }
  return Math.sign(total);
}

function pavedDistance(shape: PavedShape, x: number, z: number): number {
  if (shape.kind === 'circle') return Math.hypot(x - shape.x, z - shape.z) - shape.r;
  const dx = Math.max(shape.minX - x, 0, x - shape.maxX);
  const dz = Math.max(shape.minZ - z, 0, z - shape.maxZ);
  return Math.hypot(dx, dz);
}

function colliderDistance(c: Collider, x: number, z: number): number {
  if (c.kind === 'circle') return Math.hypot(x - c.x, z - c.z) - c.r;
  const dx = Math.max(Math.abs(x - c.x) - c.halfX, 0);
  const dz = Math.max(Math.abs(z - c.z) - c.halfZ, 0);
  return Math.hypot(dx, dz);
}

/** Whether a spot keeps `margin` meters from the paved ground, every solid and every place box. */
function clearOfThings(x: number, z: number, margin: number): boolean {
  for (const shape of Object.values(PAVED)) if (pavedDistance(shape, x, z) < margin) return false;
  for (const c of COLLIDERS) if (colliderDistance(c, x, z) < margin) return false;
  // A car parked in a place's box reaches about 2.2 m from its center.
  for (const b of PLACE_BOXES) if (Math.hypot(x - b.x, z - b.z) < margin + 2.2) return false;
  return true;
}

function insideBounds(x: number, z: number, inset: number): boolean {
  return (
    x > BOUNDS.minX + inset &&
    x < BOUNDS.maxX - inset &&
    z > BOUNDS.minZ + inset &&
    z < BOUNDS.maxZ - inset
  );
}

/**
 * Ten masts at even spacing round the lap, `outside` meters beyond the outer edge. A spot that
 * would be near another stretch of track, paved ground or a solid moves on along the lap until
 * it is clear.
 */
export function mastSpots(): Mast[] {
  const outward = -loopTurn();
  const offset = TRACK_HALF_WIDTH + MASTS.outside;
  const masts: Mast[] = [];
  for (let k = 0; k < MASTS.count; k++) {
    for (let step = 0; step < 40; step++) {
      poseAt(((k + 0.5) * trackLength) / MASTS.count + step * 3, pose);
      // The car's left at heading h is (cos h, −sin h).
      const nx = outward * Math.cos(pose.heading);
      const nz = outward * -Math.sin(pose.heading);
      const x = pose.x + nx * offset;
      const z = pose.z + nz * offset;
      nearestOnTrack(x, z, nearest);
      if (nearest.distance < offset - 0.5) continue;
      if (!clearOfThings(x, z, MASTS.clear) || !insideBounds(x, z, 2)) continue;
      masts.push({ x, z, facing: Math.atan2(-nx, -nz) });
      break;
    }
  }
  return masts;
}

/** Trees: how many, and how far they keep from the track, from other things and the wall. */
export const TREES = { count: 60, fromTrack: 9, fromThings: 4, fromWall: 3, seed: 7 } as const;

export interface Tree extends Spot {
  dark: boolean;
  /** A little variety in size, 0.85 to 1.15. */
  scale: number;
}

/** How far a tree keeps from the field, the career tower, the skill wall and the tunnel's legs. */
export const TREES_FROM_WORKS = 6;

/** Whether a spot is within `TREES_FROM_WORKS` of one of the works that stand on the grass. */
function nearWorks(x: number, z: number, works: WorkFootprint): boolean {
  const clear = TREES_FROM_WORKS;
  if (Math.hypot(x - FIELD.x, z - FIELD.z) < FIELD.radius + clear) return true;
  if (colliderDistance(SOLIDS.careerTower, x, z) < clear) return true;
  const [a, b] = works.wall;
  const ex = b.x - a.x;
  const ez = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez)));
  if (Math.hypot(x - (a.x + ex * t), z - (a.z + ez * t)) < clear) return true;
  return works.legs.some((leg) => Math.hypot(x - leg.x, z - leg.z) < clear);
}

interface WorkFootprint {
  wall: readonly [Spot, Spot];
  legs: readonly Spot[];
}

/**
 * Seeded spots on the grass, clear of the track, paved ground, solids, place boxes and masts,
 * and then 6 m clear of the field, the career tower, the skill wall and the tunnel's legs: those
 * are dropped from the seeded set without choosing others, so the rest stay where they were
 * and the count may fall below 60.
 */
export function treeSpots(seed: number = TREES.seed): Tree[] {
  const works: WorkFootprint = {
    wall: skillWallSpot().ends,
    legs: tunnelFrames().flatMap((f) =>
      [-1, 1].map((side) => ({
        x: f.x - Math.cos(f.heading) * f.half * side,
        z: f.z + Math.sin(f.heading) * f.half * side,
      })),
    ),
  };
  return seededTrees(seed).filter((t) => !nearWorks(t.x, t.z, works));
}

function seededTrees(seed: number): Tree[] {
  const random = seededRandom(seed);
  const masts = mastSpots();
  const trees: Tree[] = [];
  for (let tries = 0; trees.length < TREES.count && tries < 20000; tries++) {
    const x = BOUNDS.minX + (BOUNDS.maxX - BOUNDS.minX) * random();
    const z = BOUNDS.minZ + (BOUNDS.maxZ - BOUNDS.minZ) * random();
    const dark = random() < 0.5;
    const scale = 0.85 + 0.3 * random();
    if (!insideBounds(x, z, TREES.fromWall)) continue;
    if (nearestOnTrack(x, z, nearest).distance < TREES.fromTrack) continue;
    if (!clearOfThings(x, z, TREES.fromThings)) continue;
    if (masts.some((m) => Math.hypot(m.x - x, m.z - z) < TREES.fromThings)) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 3.5)) continue;
    trees.push({ x, z, dark, scale });
  }
  return trees;
}

/** One stalk of the field: its foot, its height in meters and a phase, 0 to 1, for its shimmer. */
export interface Stalk extends Spot {
  height: number;
  phase: number;
}

/**
 * `count` seeded stalks in the field's circle (`FIELD`), even over its area, none within
 * `FIELD.fromTrees` of a tree or a mast. The same seed gives the same field, and a smaller count
 * is the start of a larger one.
 */
export function fieldSpots(count: number): Stalk[] {
  const random = seededRandom(FIELD.seed);
  const things = [...mastSpots(), ...treeSpots()];
  const stalks: Stalk[] = [];
  for (let tries = 0; stalks.length < count && tries < count * 50; tries++) {
    const angle = random() * Math.PI * 2;
    const radius = FIELD.radius * Math.sqrt(random());
    const height = FIELD.minHeight + (FIELD.maxHeight - FIELD.minHeight) * random();
    const phase = random();
    const x = FIELD.x + Math.cos(angle) * radius;
    const z = FIELD.z + Math.sin(angle) * radius;
    // The circle's edge just touches the paddock pad and the tower's pad: no stalk on or beside them.
    if (!clearOfThings(x, z, FIELD.fromPaved)) continue;
    if (things.some((t) => Math.hypot(t.x - x, t.z - z) < FIELD.fromTrees)) continue;
    stalks.push({ x, z, height, phase });
  }
  return stalks;
}
