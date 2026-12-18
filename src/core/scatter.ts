import type { Collider } from './car.ts';
import { curvatureAt } from './kerbs.ts';
import { BOUNDS, COLLIDERS, PAVED, PLACE_BOXES, type PavedShape } from './layout.ts';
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
 * Where the trackside things stand: the tyres of the boundary wall, the floodlight masts and
 * the trees. Pure numbers; `scene/Trackside.tsx` draws them.
 */

export interface Spot {
  x: number;
  z: number;
}

/** The tyre wall: one ring of tyres round `BOUNDS`, each sixth white. */
export const TYRE_WALL = { spacing: 1.1, radius: 0.5, height: 0.9, whiteEvery: 6 } as const;

export interface Tyre extends Spot {
  white: boolean;
}

/**
 * The tyres along the four sides of the boundary, about `spacing` apart, centred one radius
 * outside it so their inner faces are the edge the car stops at. Each corner has one tyre.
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

/** Whether a spot keeps `margin` metres from the paved ground, every solid and every place box. */
function clearOfThings(x: number, z: number, margin: number): boolean {
  for (const shape of Object.values(PAVED)) if (pavedDistance(shape, x, z) < margin) return false;
  for (const c of COLLIDERS) if (colliderDistance(c, x, z) < margin) return false;
  // A car parked in a place's box reaches about 2.2 m from its centre.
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
 * Ten masts at even spacing round the lap, `outside` metres beyond the outer edge. A spot that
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

/** Seeded spots on the grass, clear of the track, paved ground, solids, place boxes and masts. */
export function treeSpots(seed: number = TREES.seed): Tree[] {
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

/** A board beside the track: where it stands and the heading its face looks along. */
export interface BoardSpot extends Spot {
  facing: number;
}

/**
 * The lap boards: one per career stop, `outside` metres beyond the track's edge beside the lap
 * chart's markers, turned `toward` radians from square-on to the oncoming car toward the track.
 * `clear` is the room they keep from paved ground, solids, masts and trees.
 */
export const LAP_BOARDS = { outside: 7, clear: 2.5, toward: 0.5 } as const;

/** The masts and trees, worked out once: boards keep clear of both. */
let obstacles: Spot[] | null = null;
function boardObstacles(): Spot[] {
  obstacles ??= [...mastSpots(), ...treeSpots()];
  return obstacles;
}

/** Whether a spot is clear of the things boards must not stand in or against. */
function clearForBoard(x: number, z: number, offset: number, clear: number): boolean {
  nearestOnTrack(x, z, nearest);
  if (nearest.distance < offset - 0.5) return false;
  if (!clearOfThings(x, z, clear) || !insideBounds(x, z, 2)) return false;
  for (const o of boardObstacles()) if (Math.hypot(x - o.x, z - o.z) < clear + 1) return false;
  return true;
}

/**
 * Where the `count` lap boards stand: beside `poseAt((i + 0.5) / count · trackLength)`, on the
 * outside of the lap if there is room, else the inside, else a little further on. Each faces
 * the cars coming toward it, turned part of the way to the track.
 */
export function lapBoardSpots(count: number): BoardSpot[] {
  const outward = -loopTurn();
  const offset = TRACK_HALF_WIDTH + LAP_BOARDS.outside;
  const spots: BoardSpot[] = [];
  for (let i = 0; i < count; i++) {
    let placed = false;
    for (let step = 0; step < 12 && !placed; step++) {
      for (const side of [outward, -outward]) {
        poseAt(((i + 0.5) / count) * trackLength + step * 2.5, pose);
        // The car's left at heading h is (cos h, −sin h).
        const nx = side * Math.cos(pose.heading);
        const nz = side * -Math.sin(pose.heading);
        const x = pose.x + nx * offset;
        const z = pose.z + nz * offset;
        if (!clearForBoard(x, z, offset, LAP_BOARDS.clear)) continue;
        // Back along the track, swung toward the track by `toward`.
        const back = pose.heading + Math.PI;
        const toTrack = Math.atan2(-nx, -nz);
        const swing = Math.atan2(Math.sin(toTrack - back), Math.cos(toTrack - back));
        spots.push({ x, z, facing: back + Math.sign(swing) * LAP_BOARDS.toward });
        placed = true;
        break;
      }
    }
    if (!placed) throw new Error(`lapBoardSpots: no room for board ${i + 1}`);
  }
  return spots;
}

/**
 * The skill boards: low boards on the outside of the straights, facing the track. `every` is
 * the spacing tried along the lap, `straighter` the largest curvature (1/m) that counts as
 * straight, and `apart` the room kept from the lap boards.
 */
export const SKILL_BOARDS = {
  max: 12,
  outside: 4.5,
  clear: 2,
  every: 9,
  straighter: 1 / 150,
  apart: 8,
} as const;

/** Up to `SKILL_BOARDS.max` spots on the straights, spread evenly over those that are free. */
export function skillBoardSpots(count: number, laps: number): BoardSpot[] {
  const outward = -loopTurn();
  const offset = TRACK_HALF_WIDTH + SKILL_BOARDS.outside;
  const lapBoards = lapBoardSpots(laps);
  const free: BoardSpot[] = [];
  for (let d = 0; d < trackLength; d += SKILL_BOARDS.every) {
    if (Math.abs(curvatureAt(d)) > SKILL_BOARDS.straighter) continue;
    poseAt(d, pose);
    const nx = outward * Math.cos(pose.heading);
    const nz = outward * -Math.sin(pose.heading);
    const x = pose.x + nx * offset;
    const z = pose.z + nz * offset;
    if (!clearForBoard(x, z, offset, SKILL_BOARDS.clear)) continue;
    if (lapBoards.some((b) => Math.hypot(x - b.x, z - b.z) < SKILL_BOARDS.apart)) continue;
    free.push({ x, z, facing: Math.atan2(-nx, -nz) });
  }
  const want = Math.min(count, SKILL_BOARDS.max, free.length);
  return Array.from(
    { length: want },
    (_, i) => free[Math.floor(((i + 0.5) * free.length) / want)]!,
  );
}

/**
 * Which skills go on the boards: the first of each group, then the rest in order, up to `max`.
 */
export function boardSkills(
  groups: readonly { skills: readonly string[] }[],
  max: number,
): string[] {
  const firsts = groups.map((g) => g.skills[0]).filter((s): s is string => s !== undefined);
  const rest = groups.flatMap((g) => g.skills.slice(1));
  return [...new Set([...firsts, ...rest])].slice(0, max);
}
