import type { Collider, Surface, World } from './car.ts';
import { GRID, TRACK, TRACK_HALF_WIDTH, nearestOnTrack, type TrackNearest } from './track.ts';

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

/** The garage's middle. Its opening faces −X, onto the apron. */
export const GARAGE = { x: 104, z: -3 } as const;

/** The control tower, on its pad inside the far loop. */
export const TOWER = { x: -72, z: 12 } as const;

/** The grandstand's middle, on the infield side of the main straight. */
export const GRANDSTAND = { x: 54, z: 27 } as const;

/**
 * The name sign: cubes spelling the visitor's name on a hill past the north boundary, facing +Z.
 * `cube` and `pitch` are metres; `letterGap` and `lineGap` are in pitches.
 */
export const SIGN = {
  x: 66,
  baseY: 12.5,
  z: -128,
  cube: 0.8,
  pitch: 0.9,
  letterGap: 1,
  lineGap: 2,
} as const;

/** How far either side of the centre line the gantry's posts stand. */
const GANTRY_HALF_SPAN = 6.5;

const startX = TRACK.xz[0]!;
const startZ = TRACK.xz[1]!;
const startHeading = TRACK.heading[0]!;
// The car's left at heading h is (cos h, −sin h).
const leftX = Math.cos(startHeading);
const leftZ = -Math.sin(startHeading);

/**
 * The start gantry, across the track at the start line (sample 0 of `TRACK`), square to the
 * track there. The main straight bows a little, so this is not quite x = 70.
 */
export const GANTRY = {
  x: startX,
  z: startZ,
  heading: startHeading,
  posts: [
    { x: startX + leftX * GANTRY_HALF_SPAN, z: startZ + leftZ * GANTRY_HALF_SPAN },
    { x: startX - leftX * GANTRY_HALF_SPAN, z: startZ - leftZ * GANTRY_HALF_SPAN },
  ],
} as const;

/** The solid things, by what they are. `COLLIDERS` is all of them in one list. */
export const SOLIDS = {
  garage: { kind: 'box', x: GARAGE.x, z: GARAGE.z, halfX: 7, halfZ: 9 },
  bays: Array.from({ length: BAY_COUNT }, (_, i) => bayCollider(i)),
  tower: { kind: 'circle', x: TOWER.x, z: TOWER.z, r: 3.5 },
  grandstand: { kind: 'box', x: GRANDSTAND.x, z: GRANDSTAND.z, halfX: 4, halfZ: 20 },
  gantryPosts: GANTRY.posts.map((p): Collider => ({ kind: 'circle', x: p.x, z: p.z, r: 0.5 })),
} as const satisfies Record<string, Collider | readonly Collider[]>;

/** Everything solid the car can touch, apart from the boundary. */
export const COLLIDERS: readonly Collider[] = [
  SOLIDS.garage,
  ...SOLIDS.bays,
  SOLIDS.tower,
  SOLIDS.grandstand,
  ...SOLIDS.gantryPosts,
];

/** What the car's motion needs to know about the world. */
export const WORLD: World = { colliders: COLLIDERS, bounds: BOUNDS };

/** Where the car starts, and where `R` puts it back: on the grid, facing along the lap. */
export const GRID_POSE = GRID;
