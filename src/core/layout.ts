import type { Collider, Surface, World } from './car.ts';
import type { Known, Route } from './route.ts';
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

/** Where an object stands: its origin on the ground, and its turn about +Y from facing +Z. */
export interface Placement {
  position: Vec3;
  rotationY: number;
}

/** The edge of the world, lined with a tyre wall. The car stays inside it. */
export const BOUNDS = { minX: -125, maxX: 125, minZ: -108, maxZ: 100 } as const;

export type PavedShape =
  | { kind: 'rect'; minX: number; maxX: number; minZ: number; maxZ: number }
  | { kind: 'circle'; x: number; z: number; r: number };

/**
 * The garage (Career): open on its −X side, onto the apron, so the car can drive in. `x` and
 * `z` are its middle; it is `deep` along x and `wide` along z, with walls `wall` thick.
 */
export const GARAGE = { x: 104, z: -3, deep: 14, wide: 18, wall: 0.3 } as const;

/** Paved ground beside the track: the garage apron and floor, the paddock pad, the tower's pad, and their links. */
export const PAVED = {
  apron: { kind: 'rect', minX: 75.5, maxX: 97, minZ: -28, maxZ: 22 },
  garageFloor: {
    kind: 'rect',
    minX: GARAGE.x - GARAGE.deep / 2,
    maxX: GARAGE.x + GARAGE.deep / 2,
    minZ: GARAGE.z - GARAGE.wide / 2,
    maxZ: GARAGE.z + GARAGE.wide / 2,
  },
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

/**
 * What is under a point: tarmac on the track and the paved shapes, grass everywhere else. Writes
 * the nearest place on the track into `nearest` (a scratch object if none is given), always, so
 * the simulation's one search a step also serves the zone, lap and map code.
 */
export function surfaceAt(x: number, z: number, nearest: TrackNearest = nearestScratch): Surface {
  const onTrack = nearestOnTrack(x, z, nearest).distance <= TRACK_HALF_WIDTH;
  return onTrack || onPaved(x, z) ? 'tarmac' : 'grass';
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

/** The control tower, on its pad inside the far loop. */
export const TOWER = { x: -72, z: 12 } as const;

/** The grandstand's middle, on the infield side of the main straight. */
export const GRANDSTAND = { x: 54, z: 27 } as const;

/**
 * The floodlight: a directional light shining from here toward the origin, from high above the
 * grandstand's side of the circuit (docs/world.md, "Look"). Only its direction matters.
 */
export const FLOODLIGHT = { from: [30, 60, 40] } as const satisfies { from: Vec3 };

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

/** The hill under the name sign: a half sphere scaled to these sizes (x, y, z), metres. */
export const SIGN_HILL = { x: 66, z: -132, size: [60, 12, 22] } as const satisfies {
  x: number;
  z: number;
  size: Vec3;
};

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
  /** The garage's back wall and two side walls. The −X side is open: the car drives in. */
  garageWalls: [
    {
      kind: 'box',
      x: GARAGE.x + GARAGE.deep / 2 - GARAGE.wall / 2,
      z: GARAGE.z,
      halfX: GARAGE.wall / 2,
      halfZ: GARAGE.wide / 2,
    },
    ...[-1, 1].map((side): Collider => ({
      kind: 'box',
      x: GARAGE.x,
      z: GARAGE.z + side * (GARAGE.wide / 2 - GARAGE.wall / 2),
      halfX: GARAGE.deep / 2,
      halfZ: GARAGE.wall / 2,
    })),
  ],
  bays: Array.from({ length: BAY_COUNT }, (_, i) => bayCollider(i)),
  tower: { kind: 'circle', x: TOWER.x, z: TOWER.z, r: 3.5 },
  grandstand: { kind: 'box', x: GRANDSTAND.x, z: GRANDSTAND.z, halfX: 4, halfZ: 20 },
  gantryPosts: GANTRY.posts.map((p): Collider => ({ kind: 'circle', x: p.x, z: p.z, r: 0.5 })),
} as const satisfies Record<string, Collider | readonly Collider[]>;

/** Everything solid the car can touch, apart from the boundary. */
export const COLLIDERS: readonly Collider[] = [
  ...SOLIDS.garageWalls,
  ...SOLIDS.bays,
  SOLIDS.tower,
  SOLIDS.grandstand,
  ...SOLIDS.gantryPosts,
];

/** What the car's motion needs to know about the world. */
export const WORLD: World = { colliders: COLLIDERS, bounds: BOUNDS };

/** The grid slot: on the main straight, facing along the lap. */
export const GRID_POSE = GRID;

/** The car is in a place's box when its centre is within this of the box's centre, metres. */
export const ZONE_RADIUS = 2.8;

/** How far from the middle of the paddock each bay's box is, in front of the bay. */
const BAY_BOX_DISTANCE = 13.5;

/** How far from the middle of the paddock each bay stands. */
const BAY_DISTANCE = 21;

/** How far inside the garage's opening the career box is. */
const GARAGE_BOX_INSET = 5;

/**
 * Where bay `i` stands and which way it is turned: on the arc round the paddock, its open front
 * facing the middle.
 */
export function bayPlacement(i: number): Placement {
  const a = bayAngle(i);
  return {
    position: [PADDOCK.x + BAY_DISTANCE * Math.cos(a), 0, PADDOCK.z + BAY_DISTANCE * Math.sin(a)],
    rotationY: Math.atan2(-Math.cos(a), -Math.sin(a)),
  };
}

/**
 * Where a car parks to open a place, and which way a car placed there faces: out, away from
 * the building, so accelerating drives clear of it.
 */
export interface PlaceBox {
  place: 'career' | 'projects' | 'bay' | 'contact';
  /** The bay's number, 0 to 5, for a bay's box. */
  bay?: number;
  x: number;
  z: number;
  heading: number;
}

/**
 * Every place's painted box: inside the garage facing out of its opening, in the middle of the
 * paddock, in front of each of the six bays facing the middle, and in front of the tower facing
 * away from it.
 */
export const PLACE_BOXES: readonly PlaceBox[] = [
  {
    place: 'career',
    x: GARAGE.x - GARAGE.deep / 2 + GARAGE_BOX_INSET,
    z: GARAGE.z,
    heading: -Math.PI / 2,
  },
  { place: 'projects', x: PADDOCK.x, z: PADDOCK.z, heading: -Math.PI / 2 },
  ...Array.from({ length: BAY_COUNT }, (_, i): PlaceBox => {
    const a = bayAngle(i);
    return {
      place: 'bay',
      bay: i,
      x: PADDOCK.x + BAY_BOX_DISTANCE * Math.cos(a),
      z: PADDOCK.z + BAY_BOX_DISTANCE * Math.sin(a),
      heading: Math.atan2(-Math.cos(a), -Math.sin(a)),
    };
  }),
  { place: 'contact', x: TOWER.x + 9, z: TOWER.z, heading: Math.PI / 2 },
];

const CAREER_BOX = 0;
const PROJECTS_BOX = 1;
const FIRST_BAY_BOX = 2;
const CONTACT_BOX = FIRST_BAY_BOX + BAY_COUNT;

/**
 * Where the car starts, and where `R` puts it back: in the career box inside the garage, nose
 * out toward the apron and the track.
 */
export const START_POSE: Readonly<{ x: number; z: number; heading: number }> =
  PLACE_BOXES[CAREER_BOX]!;

/** Which of `PLACE_BOXES` a route parks in, or −1 for home. An unknown project is the overview. */
export function boxIndexFor(route: Route, known: Known): number {
  switch (route.space) {
    case 'home':
      return -1;
    case 'career':
      return CAREER_BOX;
    case 'contact':
      return CONTACT_BOX;
    case 'projects': {
      const bay = route.project ? known.projects.indexOf(route.project) : -1;
      return bay >= 0 && bay < BAY_COUNT ? FIRST_BAY_BOX + bay : PROJECTS_BOX;
    }
  }
}

/** Where the car is for a route: its place's box, or the grid for home. */
export function boxFor(
  route: Route,
  known: Known,
): Readonly<{ x: number; z: number; heading: number }> {
  const index = boxIndexFor(route, known);
  return index < 0 ? GRID_POSE : PLACE_BOXES[index]!;
}

/**
 * Which of `PLACE_BOXES` a point is in (within `ZONE_RADIUS` of its centre), or −1. The boxes
 * are further apart than two radii, so at most one matches. Allocates nothing.
 */
export function zoneIndexAt(x: number, z: number): number {
  for (let i = 0; i < PLACE_BOXES.length; i++) {
    const b = PLACE_BOXES[i]!;
    if ((x - b.x) ** 2 + (z - b.z) ** 2 <= ZONE_RADIUS * ZONE_RADIUS) return i;
  }
  return -1;
}

/**
 * The route a box opens: the career overview, the projects overview, a bay's project, or
 * contact. `null` for no box, or a bay with no project in it.
 */
export function routeForBox(index: number, known: Known): Route | null {
  const box = PLACE_BOXES[index];
  if (!box) return null;
  if (box.place === 'career') return { space: 'career', stop: null };
  if (box.place === 'projects') return { space: 'projects', project: null };
  if (box.place === 'contact') return { space: 'contact' };
  const project = known.projects[box.bay ?? -1];
  return project ? { space: 'projects', project } : null;
}

/** The route of the box a point is in, or `null`. */
export function zoneAt(x: number, z: number, known: Known): Route | null {
  return routeForBox(zoneIndexAt(x, z), known);
}
