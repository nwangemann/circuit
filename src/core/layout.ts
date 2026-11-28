import type { Collider, Surface, World } from './car.ts';
import { GRID, TRACK_HALF_WIDTH, nearestOnTrack, type TrackNearest } from './track.ts';

/**
 * Where everything stands, and where the camera stands to look at it. One unit is one metre and
 * +Y is up. Pure numbers; the scene reads them, and docs/world.md has the map.
 */
export type Vec3 = readonly [x: number, y: number, z: number];

/** A resting view of the camera: where it stands and what it looks at. */
export interface Station {
  position: Vec3;
  target: Vec3;
  /** What the station is about: the middle of the thing being shown. */
  focus: Vec3;
}

/** The edge of the world, lined with a tyre wall. The car stays inside it. */
export const BOUNDS = { minX: -125, maxX: 125, minZ: -108, maxZ: 100 } as const;

export type PavedShape =
  | { kind: 'rect'; minX: number; maxX: number; minZ: number; maxZ: number }
  | { kind: 'circle'; x: number; z: number; r: number };

/** Paved ground beside the track: the garage apron, the paddock pad, the tower's pad, and their links. */
export const PAVED = {
  apron: { kind: 'rect', minX: 75.5, maxX: 97, minZ: -28, maxZ: 22 },
  link: { kind: 'rect', minX: 40, maxX: 66, minZ: -33, maxZ: -23 },
  pad: { kind: 'circle', x: 18, z: -28, r: 26 },
  towerPad: { kind: 'circle', x: -68, z: 12, r: 16 },
  towerLink: { kind: 'rect', minX: -92, maxX: -68, minZ: 7, maxZ: 17 },
} as const satisfies Record<string, PavedShape>;

const PAVED_SHAPES: readonly PavedShape[] = Object.values(PAVED);

/** Whether a point is on one of the `PAVED` shapes (the track itself is not one of them). */
export function onPaved(x: number, z: number): boolean {
  for (const shape of PAVED_SHAPES) {
    if (shape.kind === 'rect') {
      if (x >= shape.minX && x <= shape.maxX && z >= shape.minZ && z <= shape.maxZ) return true;
    } else if ((x - shape.x) ** 2 + (z - shape.z) ** 2 <= shape.r * shape.r) return true;
  }
  return false;
}

const nearestScratch: TrackNearest = { index: 0, distance: 0, along: 0 };

/** What is under a point: tarmac on the track and the paved shapes, grass everywhere else. */
export function surfaceAt(x: number, z: number): Surface {
  if (onPaved(x, z)) return 'tarmac';
  return nearestOnTrack(x, z, nearestScratch).distance <= TRACK_HALF_WIDTH ? 'tarmac' : 'grass';
}

/** The middle of the paddock pad, which the six bays stand round. */
export const PADDOCK = { x: PAVED.pad.x, z: PAVED.pad.z } as const;

export const BAY_COUNT = 6;

/** The direction of bay `i` from the middle of the paddock, in radians from +X toward +Z. */
export function bayAngle(i: number): number {
  return ((117.5 + 25 * i) * Math.PI) / 180;
}

/** How far from the middle of the paddock each bay's collider stands. */
const BAY_COLLIDER_DISTANCE = 21.5;

const bayCollider = (i: number): Collider => ({
  kind: 'circle',
  x: PADDOCK.x + BAY_COLLIDER_DISTANCE * Math.cos(bayAngle(i)),
  z: PADDOCK.z + BAY_COLLIDER_DISTANCE * Math.sin(bayAngle(i)),
  r: 3.2,
});

/** Everything solid the car can touch, apart from the boundary. */
export const COLLIDERS: readonly Collider[] = [
  // The garage.
  { kind: 'box', x: 104, z: -3, halfX: 7, halfZ: 9 },
  // The six paddock bays.
  ...Array.from({ length: BAY_COUNT }, (_, i) => bayCollider(i)),
  // The control tower.
  { kind: 'circle', x: -72, z: 12, r: 3.5 },
  // The grandstand.
  { kind: 'box', x: 54, z: 27, halfX: 4, halfZ: 20 },
  // The two posts of the start gantry.
  { kind: 'circle', x: 63.5, z: 30, r: 0.5 },
  { kind: 'circle', x: 76.5, z: 30, r: 0.5 },
];

/** What the car's motion needs to know about the world. */
export const WORLD: World = { colliders: COLLIDERS, bounds: BOUNDS };

/** Where the car starts, and where `R` puts it back: on the grid, facing along the lap. */
export const GRID_POSE = GRID;
