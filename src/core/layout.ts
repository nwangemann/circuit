import type { AnamorphSetup } from './anamorph.ts';
import type { Collider, Strip, Surface, World } from './car.ts';
import type { Ramp } from './jump.ts';
import { CHASE } from './chase.ts';
import { GLYPHS, GLYPH_COLS, GLYPH_ROWS } from './glyphs.ts';
import type { Known, Route, Space } from './route.ts';
import { type SpiralCell, type SpiralSetup, fractalChain } from './spiral.ts';
import { DESKTOP_VIEW, chaseCameraAt } from './sightline.ts';
import {
  GRID,
  TRACK,
  TRACK_HALF_WIDTH,
  nearestOnTrack,
  poseAt,
  trackLength,
  type TrackNearest,
} from './track.ts';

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
 * `z` are its middle; it is `deep` along x and `wide` along z, with walls `wall` thick and
 * `high` to the underside of the roof.
 */
export const GARAGE = { x: 104, z: -3, deep: 14, wide: 18, wall: 0.3, high: 6 } as const;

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

/**
 * The garage's light on the apron in the lit look: a wedge on the ground from the opening
 * (`x`, between `minZ` and `maxZ`), `reach` metres toward the track, wider by `spread` each side
 * at its far end.
 */
export const SPILL = {
  x: GARAGE.x - GARAGE.deep / 2,
  minZ: GARAGE.z - GARAGE.wide / 2 + GARAGE.wall,
  maxZ: GARAGE.z + GARAGE.wide / 2 - GARAGE.wall,
  reach: 18,
  spread: 5,
  y: 0.027,
} as const;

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

/**
 * What is wet in the lit look: the whole track and every paved shape, so all the tarmac mirrors
 * what is lit. The shapes overlap (the track crosses the links, the pad meets its link);
 * `scene/Wet.tsx` draws each point of the ground once.
 */
export const WET = { paved: PAVED_SHAPES } as const;

/** Whether the ground at a point is wet: any tarmac, on the track or beside it. */
export function isWet(x: number, z: number): boolean {
  return surfaceAt(x, z) === 'tarmac';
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

/** The height of the middle of the gantry's row of start lamps, and half the row's length. */
export const GANTRY_LAMPS_Y = 8.3;
export const GANTRY_LAMPS_HALF = 3;

/**
 * The career tower (docs/world.md, "Around the lap"): one slab for each role, stacked in lap
 * order from the ground up, in the south-west corner where the car points as it leaves the far
 * sweep. Each slab is `thick` tall with a `gap` of air above it; the lowest is `base` square and
 * each is `grow` wider than the one below and turned `turn` radians from it. `strip` is the
 * thickness of the light round a slab's edges. A slab's start year is in lit cubes on the face
 * that looks toward the chase camera `eyeAt` of the way round the lap. `half` is the collider's
 * half-width: the slabs that reach past it are over 10 m up.
 */
export const CAREER_TOWER = {
  x: -110,
  z: 66,
  slabs: 7,
  thick: 3,
  gap: 0.6,
  base: 6,
  grow: 1,
  turn: (12 * Math.PI) / 180,
  strip: 0.14,
  eyeAt: 0.58,
  half: 6,
} as const;

/** The tower's height, to the top of its highest slab. */
export const CAREER_TOWER_HEIGHT =
  CAREER_TOWER.slabs * CAREER_TOWER.thick + (CAREER_TOWER.slabs - 1) * CAREER_TOWER.gap;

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
  careerTower: {
    kind: 'box',
    x: CAREER_TOWER.x,
    z: CAREER_TOWER.z,
    halfX: CAREER_TOWER.half,
    halfZ: CAREER_TOWER.half,
  },
} as const satisfies Record<string, Collider | readonly Collider[]>;

/** Everything solid the car can touch, apart from the boundary. */
export const COLLIDERS: readonly Collider[] = [
  ...SOLIDS.garageWalls,
  ...SOLIDS.bays,
  SOLIDS.tower,
  SOLIDS.grandstand,
  ...SOLIDS.gantryPosts,
  SOLIDS.careerTower,
];

/**
 * The gate: a dark portal over the track before the start line, crowned with a fractal spiral
 * of lit cubes like the name's (`core/spiral.ts`). Metres. `clear` is the grass between the
 * tarmac's edge and a leg, `leg` a leg's width across the track and `deep` its depth along it;
 * the lintel is the top `lintel` metres. The spiral's centre is `spiralY` up, on the face
 * toward oncoming cars.
 * `step` is how far along the lap a gate moves at a time to find grass for both legs, and
 * `beforeLine` how far before the start line the last gate stands. It is not solid: the car
 * cannot reach the legs' grass without leaving the track, and nothing within 3 m of the tarmac
 * stops it.
 */
export const GATE = {
  height: 14,
  clear: 2,
  leg: 1.2,
  deep: 1.2,
  lintel: 5,
  spiralY: 11.5,
  spiral: {
    radius: 2.4,
    shrink: 0.74,
    gap: 0.3,
    turns: 1.25,
    inner: 0.14,
    halfWidth: 9.3,
    legX: 8.5,
    drop: 11,
    grid: 7,
    fill: 0.88,
    least: 0.18,
  },
  step: 2.5,
  beforeLine: 9,
} as const satisfies Record<string, number | SpiralSetup>;

/** How far the gate's legs stand from the centre line, to the middle of a leg. */
export const GATE_HALF_SPAN = TRACK_HALF_WIDTH + GATE.clear + GATE.leg / 2;

/** The clear opening under the gate: across the track, and up to the lintel. */
export const GATE_OPENING = {
  width: 2 * (TRACK_HALF_WIDTH + GATE.clear),
  height: GATE.height - GATE.lintel,
} as const;

/** A gate: its middle on the centre line, the track's heading there, and its two legs. */
export interface GateSpot {
  x: number;
  z: number;
  heading: number;
  /** The heading its lit face looks along: back at the cars coming toward it. */
  facing: number;
  legs: readonly [{ x: number; z: number }, { x: number; z: number }];
}

const gatePose = { x: 0, z: 0, heading: 0 };

/** Whether a leg may stand here: on grass, with its whole foot `clear` from the tarmac. */
function legStands(x: number, z: number): boolean {
  if (nearestOnTrack(x, z, nearestScratch).distance < GATE_HALF_SPAN - 0.05) return false;
  const reach = Math.hypot(GATE.leg, GATE.deep) / 2;
  for (const [dx, dz] of [
    [0, 0],
    [reach, 0],
    [-reach, 0],
    [0, reach],
    [0, -reach],
  ] as const) {
    if (onPaved(x + dx, z + dz)) return false;
  }
  return true;
}

/**
 * Where the gate stands: square across the track `beforeLine` metres before the start line, or
 * a little further on if a leg would stand on paved ground. From the last corner to here is the
 * straight a phone's chase camera needs to hold it for 1.5 s (`core/sightline.ts`), and here it
 * is over the grid slot, above and beside what the camera shows from the grid.
 */
export function gateSpot(): GateSpot {
  for (let tries = 0; tries < 24; tries++) {
    poseAt((trackLength - GATE.beforeLine + tries * GATE.step) % trackLength, gatePose);
    // The car's left at heading h is (cos h, −sin h).
    const lx = Math.cos(gatePose.heading) * GATE_HALF_SPAN;
    const lz = -Math.sin(gatePose.heading) * GATE_HALF_SPAN;
    const left = { x: gatePose.x + lx, z: gatePose.z + lz };
    const right = { x: gatePose.x - lx, z: gatePose.z - lz };
    if (!legStands(left.x, left.z) || !legStands(right.x, right.z)) continue;
    return {
      x: gatePose.x,
      z: gatePose.z,
      heading: gatePose.heading,
      facing: gatePose.heading + Math.PI,
      legs: [left, right],
    };
  }
  throw new Error('gateSpot: no room for the gate');
}

/**
 * The gate's lit cubes, in its own frame: `x` across the track from its middle, `y` up from the
 * ground. The spiral of `GATE.spiral` about `spiralY`, without the cells that would hang in the
 * opening over the road or reach the ground.
 */
export function gateLights(): SpiralCell[] {
  return fractalChain(GATE.spiral)
    .map((cell) => ({ ...cell, y: cell.y + GATE.spiralY }))
    .filter(
      (cell) =>
        cell.y - cell.size / 2 > 0 &&
        !(
          Math.abs(cell.x) - cell.size / 2 < GATE_OPENING.width / 2 &&
          cell.y - cell.size / 2 < GATE_OPENING.height
        ),
    );
}

/**
 * The anamorphic monogram (docs/world.md, "Around the lap"): the initials as lit bars hung over
 * the grass of the north-west corner, at different depths, so that they line up only from one
 * stretch of the top straight (`core/anamorph.ts`). The eye is where a desktop's chase camera
 * stands `at` of the way round the lap; the picture stands `distance` metres along that
 * camera's aim, `height` tall with its bottom edge `baseY` up, and the bars are spread over
 * `spread` metres of depth. `clear` is the least any bar or post keeps from the tarmac. Each bar
 * hangs on a post `post` square. Not solid.
 */
export const MONOGRAM_WORK = {
  at: 0.34,
  distance: 105,
  height: 12,
  baseY: 3,
  spread: 30,
  seed: 5,
  clear: 3,
  post: 0.12,
} as const;

/** The monogram's eye, foot and spread, for `anamorphBars`. */
export function monogramSetup(): AnamorphSetup {
  const { position, target } = chaseCameraAt(MONOGRAM_WORK.at * trackLength, DESKTOP_VIEW.aspect);
  const dx = target[0] - position[0];
  const dz = target[2] - position[2];
  const aim = Math.hypot(dx, dz);
  return {
    eye: position,
    foot: {
      x: position[0] + (dx / aim) * MONOGRAM_WORK.distance,
      z: position[2] + (dz / aim) * MONOGRAM_WORK.distance,
    },
    baseY: MONOGRAM_WORK.baseY,
    spread: MONOGRAM_WORK.spread,
    seed: MONOGRAM_WORK.seed,
  };
}

/**
 * The fins (docs/world.md, "Around the lap"): two rows of tall thin blades on the grass outside
 * the far sweep, on arcs about the sweep's own centre, each blade square to the line from that
 * centre. Both rows have a blade on every `pitch` of bearing, `fill` of it wide, so from the
 * centre each back blade stands exactly behind a front one; from the road, which is off the
 * centre, they fall in and out of step along the rows, and those bands travel with the car.
 * Bearings are from the centre: 0 toward +Z, growing toward +X. Not solid.
 */
export const FINS = {
  centre: { x: -46.3, z: 11 },
  radii: [66, 71],
  from: -1.95,
  to: -0.7,
  pitch: 0.0226,
  fill: 0.5,
  height: 12,
  thick: 0.08,
  clear: 3,
} as const;

/** One blade: its foot, the heading its face looks along (at the centre), its width and its row. */
export interface FinSpot {
  x: number;
  z: number;
  facing: number;
  width: number;
  row: number;
}

/** Every blade of the fins, the front row (nearest the road) first. */
export function finSpots(): FinSpot[] {
  const count = Math.floor((FINS.to - FINS.from) / FINS.pitch) + 1;
  const spots: FinSpot[] = [];
  FINS.radii.forEach((radius, row) => {
    for (let i = 0; i < count; i++) {
      const bearing = FINS.from + i * FINS.pitch;
      spots.push({
        x: FINS.centre.x + Math.sin(bearing) * radius,
        z: FINS.centre.z + Math.cos(bearing) * radius,
        facing: bearing + Math.PI,
        width: radius * FINS.pitch * FINS.fill,
        row,
      });
    }
  });
  return spots;
}

/**
 * The jumps (`core/jump.ts`): a low ramp right across the road at each of `JUMP_PLACES`. A lip is
 * at `at` of the lap, where the straight has room for the flight and the landing before the next
 * corner begins. `clear` is how far (metres) the ramp's slope and back stand from the start line,
 * the grid, the year marks and the arrow: 12 m, but the second ramp has the one straight with room
 * for a boosted flight and takes the 6 m that stretch has, so the strip can sit just before it.
 */
export const JUMP_PLACES: readonly { at: number; clear: number }[] = [
  { at: 0.81, clear: 12 },
  { at: 0.966, clear: 6 },
];
export const JUMP_ATS: readonly number[] = JUMP_PLACES.map((place) => place.at);
export const JUMP_RAMPS: readonly Readonly<Ramp>[] = JUMP_ATS.map((at) => ({
  lip: at * trackLength,
  halfWidth: TRACK_HALF_WIDTH,
  lapLength: trackLength,
}));

/**
 * The boost strips (`BOOST` in `core/car.ts`): the road's whole width for `BOOST_LENGTH` metres
 * from each of `BOOST_PLACES` (`at` a fraction of the lap). The first is at the start of the top
 * straight, so the boost is spent along it and is over before the monogram lines up at the
 * straight's end. The second is at the start of the stretch before the last ramp, so the car
 * meets that lip still boosted; like that ramp it stands only `clear` (6 m) from the last year
 * mark, which was moved back to make the room.
 */
export const BOOST_PLACES: readonly { at: number; clear: number }[] = [
  { at: 0.235, clear: 12 },
  { at: 0.945, clear: 6 },
];
export const BOOST_ATS: readonly number[] = BOOST_PLACES.map((place) => place.at);
export const BOOST_LENGTH = 6;
export const BOOST_STRIPS: readonly Readonly<Strip>[] = BOOST_ATS.map((at) => ({
  from: at * trackLength,
  length: BOOST_LENGTH,
  halfWidth: TRACK_HALF_WIDTH,
  lapLength: trackLength,
}));

/**
 * The tunnel: `frames` square frames over the top straight, evenly spaced by distance along the
 * lap from `from` to `to` (fractions of the lap, both ends included). Each is square to the
 * track at its place: two legs `clear` metres outside the tarmac's edges and a lintel `height`
 * up, every bar `bar` thick. Not solid. It ends at 0.30 so the monogram's read, from 0.31, is
 * clear of it.
 */
export const TUNNEL = {
  from: 0.225,
  to: 0.3,
  frames: 26,
  clear: 2,
  height: 7.5,
  bar: 0.14,
} as const;

/** One tunnel frame: its centre on the road, the road's heading there, and half its span. */
export interface TunnelFrame {
  /** Metres along the lap. */
  along: number;
  x: number;
  z: number;
  heading: number;
  /** Metres from the centre line to the middle of a leg. */
  half: number;
}

/** The tunnel's frames in lap order. */
export function tunnelFrames(): TunnelFrame[] {
  const half = TRACK_HALF_WIDTH + TUNNEL.clear + TUNNEL.bar / 2;
  const first = TUNNEL.from * trackLength;
  const step = ((TUNNEL.to - TUNNEL.from) * trackLength) / (TUNNEL.frames - 1);
  const at = { x: 0, z: 0, heading: 0 };
  return Array.from({ length: TUNNEL.frames }, (_, i) => {
    const along = first + i * step;
    poseAt(along, at);
    return { along, x: at.x, z: at.z, heading: at.heading, half };
  });
}

/** One slab of the career tower, in the tower's own frame (its middle on the ground at the tower's spot). */
export interface TowerSlab {
  /** Its role's start year. */
  year: string;
  /** Height of its underside, and its side, metres. */
  baseY: number;
  width: number;
  /** Its turn about +Y, radians: the heading of the normal of the face that carries the year. */
  face: number;
  /** The distance between the year's lit cubes, metres, and the cube's edge. */
  pitch: number;
  cube: number;
  /** The year's lit cells: x across the face to the viewer's right, y up from the slab's middle, as `signCubes` gives. */
  cells: { x: number; y: number }[];
}

/**
 * The seven slabs for the roles' start years, in lap order from the ground up. Each year is on
 * the face (of the four, at right angles) whose normal looks nearest toward the chase camera
 * `CAREER_TOWER.eyeAt` of the way round the lap, so it reads from the run toward the tower. The
 * year fills 0.84 of the slab's width, or the slab's thickness less 0.6 m, whichever is smaller.
 */
export function towerSlabs(years: readonly string[]): TowerSlab[] {
  const t = CAREER_TOWER;
  const eye = chaseCameraAt(t.eyeAt * trackLength, DESKTOP_VIEW.aspect).position;
  const wantX = eye[0] - t.x;
  const wantZ = eye[2] - t.z;
  const columns = 4 * GLYPH_COLS + 3;
  return years.map((year, i) => {
    const width = t.base + t.grow * i;
    const turn = t.turn * i;
    let face = turn;
    let best = -Infinity;
    for (let k = 0; k < 4; k++) {
      const heading = turn + (k * Math.PI) / 2;
      const score = Math.sin(heading) * wantX + Math.cos(heading) * wantZ;
      if (score > best) {
        best = score;
        face = heading;
      }
    }
    const pitch = Math.min((0.84 * width) / (columns - 1), (t.thick - 0.6) / (GLYPH_ROWS - 1));
    const cells: { x: number; y: number }[] = [];
    for (let row = 0; row < GLYPH_ROWS; row++) {
      for (let col = 0; col < columns; col++) {
        const digit = Math.floor(col / (GLYPH_COLS + 1));
        const at = col - digit * (GLYPH_COLS + 1);
        if (at >= GLYPH_COLS || GLYPHS[year[digit] ?? ' ']?.[row]?.[at] !== '#') continue;
        cells.push({
          x: (col - (columns - 1) / 2) * pitch,
          y: ((GLYPH_ROWS - 1) / 2 - row) * pitch,
        });
      }
    }
    return {
      year,
      baseY: i * (t.thick + t.gap),
      width,
      face,
      pitch,
      cube: pitch * 0.85,
      cells,
    };
  });
}

/**
 * The wall of skills (docs/world.md, "Around the lap"): one tall poster of lettered names outside
 * the last corner, standing `baseY` up on `posts` thin dark posts and facing the track (the
 * lap's heading `at` of the way round, a quarter-turn on). `width` is its width, `letter` the
 * height of a capital and `lineGap` the space under a line, for at most `lines` lines; its
 * height is `lines` × (`letter` + `lineGap`). Names are set in `advance` metres a letter, with
 * `gap` letters between two on a line. Not solid: it is more than 8 m from the tarmac.
 */
export const SKILL_WALL = {
  x: 46,
  z: 95,
  at: 0.89,
  width: 30,
  baseY: 1.5,
  letter: 2,
  lineGap: 0.7,
  lines: 5,
  advance: 1.5,
  gap: 2,
  posts: 4,
  post: 0.3,
} as const;

/** The wall's height, metres. */
export const SKILL_WALL_HEIGHT = SKILL_WALL.lines * (SKILL_WALL.letter + SKILL_WALL.lineGap);

/** How many letters fit across the wall. */
export const SKILL_WALL_COLUMNS = Math.floor(SKILL_WALL.width / SKILL_WALL.advance);

/** The wall: its middle on the ground, the heading its lettered face looks along, and its two ends. */
export interface SkillWallSpot {
  x: number;
  z: number;
  facing: number;
  ends: readonly [{ x: number; z: number }, { x: number; z: number }];
}

/** Where the wall stands and which way it faces: toward the track, square to the lap's heading at `at`. */
export function skillWallSpot(): SkillWallSpot {
  const { heading } = poseAt(SKILL_WALL.at * trackLength, { x: 0, z: 0, heading: 0 });
  const facing = heading + Math.PI / 2;
  // The face's right, seen from in front, is (cos facing, −sin facing).
  const rx = (Math.cos(facing) * SKILL_WALL.width) / 2;
  const rz = (-Math.sin(facing) * SKILL_WALL.width) / 2;
  return {
    x: SKILL_WALL.x,
    z: SKILL_WALL.z,
    facing,
    ends: [
      { x: SKILL_WALL.x - rx, z: SKILL_WALL.z - rz },
      { x: SKILL_WALL.x + rx, z: SKILL_WALL.z + rz },
    ],
  };
}

/**
 * The field: a circle of grass in the infield, the largest clear one on the map (6 m and more
 * from the tarmac, off every paved shape and place area), full of thin upright lit stalks
 * `minHeight` to `maxHeight` metres tall and `thick` across, none within `fromTrees` metres of
 * a tree or a mast and `fromPaved` of a paved shape or solid (the circle's edge touches the paddock's pad and the tower's). `seed` fixes their places (`fieldSpots` in `core/scatter.ts`). Not solid.
 */
export const FIELD = {
  x: -29,
  z: -5,
  radius: 28,
  seed: 13,
  minHeight: 2,
  maxHeight: 7,
  thick: 0.06,
  fromTrees: 3,
  fromPaved: 2,
} as const;

/**
 * The year marks: each career role's start year, four digits of paint lying flat across the
 * road, read by a car driving the lap's way. `from` is where each mark starts, as a fraction of
 * the lap: the places the lap boards stood, moved forward in 2 m steps until the whole mark is
 * `clear` metres from the start line, the grid slot, the direction arrow, the boost strip and
 * the ramp (the last, 2024, moved back 6 m to make room for the boosted ramp's strip, which stands
 * 6 m from it). `across` is the width of the four digits and their gaps; each glyph cell is
 * `stretch` times as long along the road as it is wide, as road paint is. `level` dims the
 * paint from `kerbWhite`.
 */
export const YEAR_MARKS = {
  from: [0.11022, 0.26702, 0.35702, 0.50011, 0.64303, 0.83481, 0.919],
  across: 8,
  stretch: 3.5,
  clear: 12,
  level: 0.55,
} as const;

/** One lit run of a year mark, in metres: across from the centre line (to the driver's right), along from the mark's start. */
export interface YearCell {
  left: number;
  right: number;
  near: number;
  far: number;
}

export interface YearMark {
  /** Metres along the lap where the mark's near edge (the digits' bottom) lies. */
  from: number;
  /** Its length along the road, metres. */
  length: number;
  year: string;
  cells: YearCell[];
}

/** The length along the road of one glyph row, and the mark's whole length, in metres. */
export function yearMarkSize(): { cell: number; length: number } {
  const columns = 4 * GLYPH_COLS + 3;
  const cell = (YEAR_MARKS.across / columns) * YEAR_MARKS.stretch;
  return { cell, length: cell * GLYPH_ROWS };
}

/**
 * The seven year marks for the roles' start years, in lap order: runs of lit cells in the
 * road's frame. The digits' tops are the far side and the first digit is on the driver's left,
 * so a car coming along the lap reads them the right way up.
 */
export function yearMarkSpots(years: readonly string[]): YearMark[] {
  const columns = 4 * GLYPH_COLS + 3;
  const width = YEAR_MARKS.across / columns;
  const { cell, length } = yearMarkSize();
  return years.map((year, i) => {
    const cells: YearCell[] = [];
    for (let row = 0; row < GLYPH_ROWS; row++) {
      const near = (GLYPH_ROWS - 1 - row) * cell;
      let run = -1;
      const close = (end: number) => {
        if (run < 0) return;
        cells.push({
          left: -YEAR_MARKS.across / 2 + run * width,
          right: -YEAR_MARKS.across / 2 + end * width,
          near,
          far: near + cell,
        });
        run = -1;
      };
      for (let col = 0; col < columns; col++) {
        const digit = Math.floor(col / (GLYPH_COLS + 1));
        const at = col - digit * (GLYPH_COLS + 1);
        const lit = at < GLYPH_COLS && GLYPHS[year[digit] ?? ' ']?.[row]?.[at] === '#';
        if (lit && run < 0) run = col;
        if (!lit) close(col);
      }
      close(columns);
    }
    return { from: (YEAR_MARKS.from[i] ?? 0) * trackLength, length, year, cells };
  });
}

/** What the car's motion needs to know about the world. */
export const WORLD: World = { colliders: COLLIDERS, bounds: BOUNDS };

/** The grid slot: on the main straight, facing along the lap. */
export const GRID_POSE = GRID;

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
 * Every place's parking spot (its box; nothing is painted there): inside the garage facing out of its opening, in the middle of the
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

/** The painted direction arrows' sizes: a shaft 0.7 m wide and a head 2.4 m across, 2.2 m long. */
export const ARROW = { halfWidth: 0.35, headHalfWidth: 1.2, headLength: 2.2 } as const;

/**
 * The turn arrow on the apron: from just outside the garage's opening it runs 4 m toward the
 * track, turns right on a 7 m circle and runs 4 m down the apron, the way the lap goes, so the
 * first thing ahead of the car as it leaves the garage says which way to turn.
 */
export const APRON_ARROW = {
  from: { x: GARAGE.x - GARAGE.deep / 2 - 2, z: GARAGE.z, heading: -Math.PI / 2 },
  before: 4,
  radius: 7,
  turn: -Math.PI / 2,
  after: 4,
} as const;

/** Where the track arrow is painted: on the main straight beside the apron, 6 m long. */
const TRACK_ARROW_NEAR = { x: 70, z: -18, length: 6 } as const;

function trackArrowPath(): { x: number; z: number }[] {
  const at = nearestOnTrack(TRACK_ARROW_NEAR.x, TRACK_ARROW_NEAR.z, {
    index: 0,
    distance: 0,
    along: 0,
  }).index;
  const x = TRACK.xz[at * 2]!;
  const z = TRACK.xz[at * 2 + 1]!;
  const h = TRACK.heading[at]!;
  const half = TRACK_ARROW_NEAR.length / 2;
  return [
    { x: x - Math.sin(h) * half, z: z - Math.cos(h) * half },
    { x: x + Math.sin(h) * half, z: z + Math.cos(h) * half },
  ];
}

/**
 * The track arrow: on the centre line of the main straight, beside the apron, pointing the way
 * the lap is driven.
 */
export const TRACK_ARROW_PATH: readonly { x: number; z: number }[] = trackArrowPath();

/**
 * Which of `PLACE_BOXES` a route parks in, or −1 for Drive and the landing. An unknown project
 * is the overview.
 */
export function boxIndexFor(route: Route, known: Known): number {
  switch (route.space) {
    case 'landing':
    case 'drive':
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

/** Where the car is for a route: its place's box, or the grid for Drive and the landing. */
export function boxFor(
  route: Route,
  known: Known,
): Readonly<{ x: number; z: number; heading: number }> {
  const index = boxIndexFor(route, known);
  return index < 0 ? GRID_POSE : PLACE_BOXES[index]!;
}

/**
 * The places' areas: stopping anywhere inside one opens its place. Each is ground the visitor can
 * already see: the garage's floor, the paddock pad, and the tower's forecourt (its pad, kept
 * clear of the track). Every point of every area is well off the track.
 */
export const PLACE_AREAS = [
  { place: 'career', shape: PAVED.garageFloor },
  { place: 'projects', shape: PAVED.pad },
  {
    place: 'contact',
    shape: { kind: 'circle', x: PAVED.towerPad.x, z: PAVED.towerPad.z, r: 14 },
  },
] as const satisfies readonly { place: 'career' | 'projects' | 'contact'; shape: PavedShape }[];

/**
 * The paddock pad within `hub` metres of its middle opens the projects overview; anywhere else on
 * the pad opens the bay whose slice the car is in, the project on the focus card.
 */
export const PADDOCK_AREA = { hub: 6 } as const;

function inShape(shape: PavedShape, x: number, z: number): boolean {
  if (shape.kind === 'rect')
    return x >= shape.minX && x <= shape.maxX && z >= shape.minZ && z <= shape.maxZ;
  return (x - shape.x) ** 2 + (z - shape.z) ** 2 <= shape.r * shape.r;
}

/** Which of `PLACE_AREAS` a point is in, or −1. The areas do not overlap. Allocates nothing. */
export function areaIndexAt(x: number, z: number): number {
  for (let i = 0; i < PLACE_AREAS.length; i++) if (inShape(PLACE_AREAS[i]!.shape, x, z)) return i;
  return -1;
}

/** The area a box lies in: its index in `PLACE_AREAS`. */
export function areaOfBox(index: number): number {
  const place = PLACE_BOXES[index]?.place;
  if (place === undefined) return -1;
  return place === 'career' ? 0 : place === 'contact' ? 2 : 1;
}

/** The angle between two directions, 0 to π. */
function apart(a: number, b: number): number {
  const d = Math.abs(a - b) % (2 * Math.PI);
  return d > Math.PI ? 2 * Math.PI - d : d;
}

/** The bay whose direction from the middle of the paddock is nearest a point's. Allocates nothing. */
export function nearestBay(x: number, z: number): number {
  const direction = Math.atan2(z - PADDOCK.z, x - PADDOCK.x);
  let best = 0;
  let least = Infinity;
  for (let i = 0; i < BAY_COUNT; i++) {
    const d = apart(direction, bayAngle(i));
    if (d < least) {
      least = d;
      best = i;
    }
  }
  return best;
}

/**
 * Which of `PLACE_BOXES` stopping at a point opens, or −1 outside every area: the garage's, the
 * tower's, and on the paddock pad the overview's in the middle, or else the bay's whose slice the
 * point is in. `bay` is the bay already in focus (−1 for none), which wins so that the project on
 * the focus card is the one that opens. Allocates nothing.
 */
export function zoneIndexAt(x: number, z: number, bay = -1): number {
  const area = areaIndexAt(x, z);
  if (area < 0) return -1;
  const place = PLACE_AREAS[area]!.place;
  if (place === 'career') return CAREER_BOX;
  if (place === 'contact') return CONTACT_BOX;
  if (Math.hypot(x - PADDOCK.x, z - PADDOCK.z) < PADDOCK_AREA.hub) return PROJECTS_BOX;
  return FIRST_BAY_BOX + (bay >= 0 && bay < BAY_COUNT ? bay : nearestBay(x, z));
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

/**
 * The box stopping at a point opens, as `zoneIndexAt`, except that a bay with no project in it
 * gives the projects overview. −1 outside every area. Allocates nothing.
 */
export function openingBoxAt(x: number, z: number, known: Known, bay = -1): number {
  const i = zoneIndexAt(x, z, bay);
  return i >= FIRST_BAY_BOX && i < CONTACT_BOX && !known.projects[i - FIRST_BAY_BOX]
    ? PROJECTS_BOX
    : i;
}

/** The route stopping at a point opens, or `null` outside every area. */
export function zoneAt(x: number, z: number, known: Known, bay = -1): Route | null {
  return routeForBox(openingBoxAt(x, z, known, bay), known);
}

// ── Camera stations ─────────────────────────────────────────────────────────

/** The camera's vertical field of view, in degrees: the chase camera's, so nothing zooms. */
export const STATION_FOV_DEG = CHASE.fovDeg;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * The part of the window a panel covers while a place is open, as fractions of the window. The
 * interface lays its panel out from the same numbers (`PANEL`), so the camera can keep its
 * subject in the part that stays free.
 */
export interface Inset {
  /** Covered on the right: a side panel on a wide window. */
  right: number;
  /** Covered at the bottom: a sheet on a narrow window. */
  bottom: number;
}

export const PANEL = {
  /** A side panel is this wide at most, in CSS pixels… */
  sideWidthPx: 420,
  /** …and never more than this share of the window. */
  sideMaxFraction: 0.4,
  /** Windows narrower than this, or taller than wide, get a bottom sheet instead. */
  sideMinWindowPx: 720,
  /** The share of the window's height the bottom sheet may take. */
  sheetFraction: 0.45,
} as const;

export const NO_INSET: Inset = { right: 0, bottom: 0 };

/** Where the panel goes for a window of `width` × `height` CSS pixels. */
export function panelInset(width: number, height: number): Inset {
  if (width >= PANEL.sideMinWindowPx && width >= height) {
    return { right: Math.min(PANEL.sideMaxFraction, PANEL.sideWidthPx / width), bottom: 0 };
  }
  return { right: 0, bottom: PANEL.sheetFraction };
}

/**
 * The dock at the foot of the window (`.dock` in `index.css`): links 44 px tall, in a bar with
 * 4 px of padding and a 1 px border, 12 px above the edge. With a little air above it, the
 * lowest `clearPx` of the window is not free for the scene's subject.
 */
export const DOCK = {
  clearPx: 72,
  /** On a very short window the dock is not given more than this share of the height. */
  maxFraction: 0.3,
} as const;

/** The share of a window `height` CSS pixels tall that the dock covers, from the bottom. */
export function dockInset(height: number): number {
  return Math.min(DOCK.maxFraction, DOCK.clearPx / Math.max(height, 1));
}

export interface StationContext {
  /** Viewport width ÷ height. */
  aspect: number;
  /** Index of the route's project (0–5), or −1 for none. */
  projectIndex: number;
  /** What a panel covers when one is open (`panelInset`). Drive ignores it. */
  inset: Inset;
  /** The share of the window's height the dock covers (`dockInset`). Only Drive uses it. */
  dock: number;
}

/** A thing to frame: a box `width` × `height` round `centre`, seen from the `toward` side. */
interface Subject {
  centre: Vec3;
  width: number;
  height: number;
  /** Horizontal unit vector from the subject toward the camera, as [x, z]. */
  toward: readonly [number, number];
  /** The camera's height above the ground. */
  eye: number;
  /** Limits on the straight-line distance from camera to subject. */
  min: number;
  max: number;
  inset: Inset;
}

const HALF_FOV_TAN = Math.tan((STATION_FOV_DEG * Math.PI) / 360);

/**
 * Stands the camera so the subject fills the free part of the window (the part no panel
 * covers), then shifts the view so the subject sits in the middle of that part: sideways by
 * moving camera and target together, and upward by tilting down.
 */
function frame(s: Subject, aspect: number): Station {
  const a = Math.max(aspect, 0.1);
  const freeW = 1 - s.inset.right;
  const freeH = 1 - s.inset.bottom;
  const forWidth = s.width / (2 * HALF_FOV_TAN * a * freeW);
  const forHeight = s.height / (2 * HALF_FOV_TAN * freeH);
  const d = clamp(Math.max(forWidth, forHeight), s.min, s.max);
  const dy = s.eye - s.centre[1];
  const horizontal = Math.sqrt(Math.max(d * d - dy * dy, 1));
  const [tx, tz] = s.toward;

  const visibleW = 2 * HALF_FOV_TAN * d * a;
  const visibleH = 2 * HALF_FOV_TAN * d;
  // The camera's right-hand direction when it looks back along `toward`.
  const side = (s.inset.right / 2) * visibleW;
  const sx = tz * side;
  const sz = -tx * side;
  const drop = (s.inset.bottom / 2) * visibleH;

  return {
    position: [s.centre[0] + tx * horizontal + sx, s.eye, s.centre[2] + tz * horizontal + sz],
    target: [s.centre[0] + sx, s.centre[1] - drop, s.centre[2] + sz],
    focus: s.centre,
  };
}

/** Windows narrower than this (width ÷ height) frame less, so the camera can stay close. */
const NARROW_ASPECT = 0.7;

/** The inner face of the garage's back wall. */
const BACK_WALL_X = GARAGE.x + GARAGE.deep / 2 - GARAGE.wall;

/**
 * The name wall: the part of the garage's back wall that carries the visitor's name and the
 * centre screen under it. `x` is the wall's inner face; `y` and `z` are its middle.
 */
export const NAME_WALL = { x: BACK_WALL_X, y: 3.4, z: GARAGE.z, width: 9.6, height: 4.6 } as const;

/** The garage's fascia: the beam across the top of its opening, which carries the start lamps. */
export const FASCIA = {
  x: GARAGE.x - GARAGE.deep / 2,
  y: 5.45,
  z: GARAGE.z,
  width: GARAGE.wide + 0.6,
  height: 1.1,
  /** The seven start lamps stand in a row this long, centred. */
  lampSpan: 6,
} as const;

/** The garage as the career stations frame it: the car, the screen behind it, the lamps above. */
const GARAGE_SUBJECT: Vec3 = [GARAGE.x, 3, GARAGE.z];

/**
 * The first view: how near the camera may stand to the name wall (2.5 m outside the opening, so
 * the whole car is in the picture above the dock), and the share of an upright phone's window
 * left under the garage for the title block.
 */
export const VISTA = { min: 17.5, narrowBottom: 0.34 } as const;

/**
 * Where the camera rests for a route. Every station frames a fixed size of the world, so a
 * portrait phone stands further back and sees the same things as a wide monitor. The camera
 * director eases between stations; this function is the only place they are defined. Drive
 * before the first input is the vista: the first view, before the visitor drives.
 */
export function stationFor(route: Route, ctx: StationContext): Station {
  const narrow = ctx.aspect < NARROW_ASPECT;

  if (route.space === 'career') {
    if (!route.stop) {
      // The whole garage front from out over the apron.
      return frame(
        {
          centre: GARAGE_SUBJECT,
          width: narrow ? 14 : 22,
          height: 7,
          toward: [-1, 0],
          // Low enough to see the top of the name under the fascia from this far out.
          eye: 3,
          min: 26,
          max: 40,
          inset: ctx.inset,
        },
        ctx.aspect,
      );
    }
    // Low and closer, square on: the car nose-on, the screen behind it and the start lamps above.
    return frame(
      {
        centre: GARAGE_SUBJECT,
        width: narrow ? 11 : 13,
        height: 6.2,
        toward: [-1, 0],
        eye: 2,
        min: 18,
        max: 30,
        inset: ctx.inset,
      },
      ctx.aspect,
    );
  }

  if (route.space === 'projects') {
    if (ctx.projectIndex < 0) {
      // High over the link road, east of the pad, so all six bays face the camera.
      return frame(
        {
          centre: [PADDOCK.x, 2, PADDOCK.z],
          width: narrow ? 30 : 46,
          height: 12,
          toward: [1, 0],
          eye: 16,
          min: 26,
          max: 75,
          inset: ctx.inset,
        },
        ctx.aspect,
      );
    }
    // On the line from the bay to the middle of the paddock, past the parked car's nose.
    const a = bayAngle(ctx.projectIndex);
    const [bx, , bz] = bayPlacement(ctx.projectIndex).position;
    return frame(
      {
        centre: [bx, 2, bz],
        width: 9,
        height: 5.5,
        toward: [-Math.cos(a), -Math.sin(a)],
        eye: 3,
        min: 16,
        max: 22,
        inset: ctx.inset,
      },
      ctx.aspect,
    );
  }

  if (route.space === 'contact') {
    // East of the tower, low, past the parked car, looking up to the tower's top.
    return frame(
      {
        centre: [TOWER.x, 6, TOWER.z],
        width: 12,
        height: 13,
        toward: [1, 0],
        eye: 2.6,
        min: 24,
        max: 34,
        inset: ctx.inset,
      },
      ctx.aspect,
    );
  }

  // Drive, the vista: at the garage's opening, low, square down the room. The car is nose-on in
  // the middle with the name wall behind it. A wide window takes in the whole back wall from
  // the opening; a phone stands out on the apron, where the name wall alone must fit.
  return frame(
    {
      centre: [NAME_WALL.x, 2.9, NAME_WALL.z],
      width: narrow ? NAME_WALL.width + 1.2 : GARAGE.wide,
      height: 5.6,
      toward: [-1, 0],
      eye: 1.6,
      min: VISTA.min,
      max: 26,
      // On a phone the garage takes the upper part of the window; the title block has the rest.
      inset: { right: 0, bottom: narrow ? Math.max(ctx.dock, VISTA.narrowBottom) : ctx.dock },
    },
    ctx.aspect,
  );
}

/**
 * The landing's resting view: low behind the car on the grid, looking up the main straight
 * through the gantry to the name on its hill. The camera stands `back` metres behind the grid
 * slot, `side` metres to the car's right (negative: its left) and `eye` metres up, and looks at
 * `look`. A tall window stands square behind the car, further back and higher, or the car
 * leaves the frame; between the aspects `narrowAt` and `wideAt` the view moves evenly from one
 * to the other.
 */
export const LANDING = {
  wide: { side: -1.8, back: 9.7, eye: 1.6, look: [70.6, 6.2, -60] },
  // Low and further back, looking a little down the straight: the car sits above the title
  // card, which takes the lower third of a tall window.
  narrow: { side: 0, back: 13.5, eye: 1.8, look: [70.4, -2, -60] },
  narrowAt: 0.6,
  wideAt: 1.3,
} as const;

/** Where the camera rests on the landing. Its focus is the middle of the gantry's row of lamps. */
export function landingStation(ctx: Pick<StationContext, 'aspect'>): Station {
  const { narrow, wide, narrowAt, wideAt } = LANDING;
  const u = clamp((ctx.aspect - narrowAt) / (wideAt - narrowAt), 0, 1);
  const mix = (a: number, b: number) => a + (b - a) * u;
  // The grid slot faces −Z (heading π): behind the car is +Z, and its right is +X.
  return {
    position: [
      GRID_POSE.x + mix(narrow.side, wide.side),
      mix(narrow.eye, wide.eye),
      GRID_POSE.z + mix(narrow.back, wide.back),
    ],
    target: [
      mix(narrow.look[0], wide.look[0]),
      mix(narrow.look[1], wide.look[1]),
      mix(narrow.look[2], wide.look[2]),
    ],
    focus: [GANTRY.x, GANTRY_LAMPS_Y, GANTRY.z],
  };
}

/**
 * The landing's lean toward a destination pointed at on the title card: the camera turns toward
 * the place by `share` of half the window's width (never past the place itself) and its eye
 * steps `step` metres that way, so the place comes in from the side. The turn stops short of
 * taking the car past `carRoom` of the way to the edge of the view. Only Career turns: the
 * paddock and the tower lie behind the grandstand from the grid, so a turn toward them only
 * filled the view with the stand. Projects and Contact lift the eye `rise` metres instead,
 * looking where it looked, and their lights answer. Drive leans in: the eye moves `forward`
 * metres up the straight and `down` lower.
 */
export const LANDING_LEAN = {
  share: 0.3,
  step: 0.4,
  carRoom: 0.85,
  /** The title card on a wide window (`.landing-card`): 1.5 rem in, up to 30 rem wide, 22 rem on a short window. */
  card: { minWidthPx: 720, leftPx: 24, widthPx: 480, shortWidthPx: 352, shortPx: 480 },
  forward: 0.9,
  down: 0.15,
  rise: 0.6,
  toward: { career: [GARAGE.x, GARAGE.z] },
} as const;

/** The share of a window's width, from the left, that the title card covers (0 when it is the lower third). */
export function landingCardInset(width: number, height: number): number {
  const c = LANDING_LEAN.card;
  if (width < c.minWidthPx || width < height) return 0;
  return Math.min(1, (c.leftPx + (height <= c.shortPx ? c.shortWidthPx : c.widthPx)) / width);
}

/**
 * The landing's view leaning toward `space`; with `null`, the resting view itself. `card` is the
 * share of the width the title card covers from the left: a lean never takes the car under it.
 */
export function landingLean(
  ctx: Pick<StationContext, 'aspect'>,
  space: Space | null,
  card = 0,
): Station {
  const rest = landingStation(ctx);
  if (space === null) return rest;
  const [px, py, pz] = rest.position;
  const [tx, ty, tz] = rest.target;
  if (space === 'drive') {
    // Up the straight, the way the view looks.
    const dx = tx - px;
    const dz = tz - pz;
    const flat = Math.hypot(dx, dz) || 1;
    const { forward, down } = LANDING_LEAN;
    return {
      position: [px + (dx / flat) * forward, py - down, pz + (dz / flat) * forward],
      target: [tx, ty, tz],
      focus: rest.focus,
    };
  }
  if (space !== 'career') {
    return { position: [px, py + LANDING_LEAN.rise, pz], target: [tx, ty, tz], focus: rest.focus };
  }
  const [ax, az] = LANDING_LEAN.toward[space];
  const look = Math.atan2(tx - px, tz - pz);
  const turn = wrap(Math.atan2(ax - px, az - pz) - look);
  const dir = Math.sign(turn);
  // The eye steps square to the view, toward the place.
  const side = dir * LANDING_LEAN.step;
  const ex = px + Math.sin(look + Math.PI / 2) * side;
  const ez = pz + Math.cos(look + Math.PI / 2) * side;
  // The view turns by a share of half its width, never past the place, and never so far that
  // a corner of the car reaches `carRoom` of the way to the edge it is turning away from, or
  // the title card's edge. A point to the left of the view is at a positive angle from its middle.
  const halfWidth = Math.atan(HALF_FOV_TAN * ctx.aspect);
  const tanHalf = Math.tan(halfWidth);
  const room = Math.atan(Math.max(0, LANDING_LEAN.carRoom - (dir < 0 ? 2 * card : 0)) * tanHalf);
  let yaw = Math.min(Math.abs(turn), LANDING_LEAN.share * halfWidth);
  for (const cx of [-1, 1]) {
    for (const cz of [-1, 1]) {
      const corner = wrap(
        Math.atan2(
          GRID_POSE.x + cx * CAR_REACH.side - ex,
          GRID_POSE.z + cz * CAR_REACH.ahead - ez,
        ) - look,
      );
      yaw = Math.min(yaw, room + dir * corner);
    }
  }
  yaw = dir * Math.max(0, yaw);
  // The target turns round the eye, as far away as it was.
  const reach = Math.hypot(tx - px, tz - pz);
  return {
    position: [ex, py, ez],
    target: [ex + Math.sin(look + yaw) * reach, ty, ez + Math.cos(look + yaw) * reach],
    focus: rest.focus,
  };
}

/**
 * Leaving the landing and coming back to it: each is one timed move of the camera, from wherever
 * it is to where it is going (`core/director.ts`, `startMove`). `seconds` is how long the move
 * takes, and `arc` how far above the straight line between the two poses its middle passes, in
 * metres, as low as clears what stands between them: low for the crane to the garage, over the
 * grandstand to the paddock, high across the infield to the tower. `side` bends the crane to the
 * garage to the left of its way, so it passes beside the car on the grid, not over it. Coming
 * back takes `back` seconds on the arc and bend of the place left; from driving, anywhere on the
 * circuit, on `driveArc`. `roll` is how far out on the apron, in metres, the car starts before
 * it rolls back into the garage's box while the camera cranes round.
 */
export const LEAVE = {
  drive: { seconds: 1.2, arc: 0 },
  career: { seconds: 2.6, arc: 6, side: 4 },
  projects: { seconds: 2.6, arc: 10 },
  contact: { seconds: 3.0, arc: 22 },
  back: 2.0,
  driveArc: 18,
  roll: 10,
} as const;

/** A timed move of the camera: how long it takes and how high its middle arcs. */
export interface Move {
  seconds: number;
  arc: number;
  /** How far the middle of the path bends to the left of its way, metres (0 when left out). */
  side?: number;
}

/**
 * The camera's move from one space to another, or `null` when the two are not the landing and
 * a destination (moves between places glide on the director's springs, as before).
 */
export function moveBetween(from: Route['space'], to: Route['space']): Move | null {
  if (from === to) return null;
  if (from === 'landing' && to !== 'landing') return LEAVE[to];
  if (to !== 'landing') return null;
  if (from === 'drive' || from === 'landing') return { seconds: LEAVE.back, arc: LEAVE.driveArc };
  const { arc, side } = LEAVE[from] as Move;
  return { seconds: LEAVE.back, arc, side: side === undefined ? 0 : -side };
}

/**
 * How long before a move off or back onto the landing ends the page's part arrives: the title
 * card rises `card` seconds before the move back lands, and a place's panel fades in `panel`
 * seconds before the move to it ends.
 */
export const ARRIVE = { card: 0.6, panel: 0.5 } as const;

/**
 * How long the card or a place's panel waits before it shows, `elapsed` seconds after the route
 * crossed from `from` to `to`: the card when the landing is reached, the panel of a place reached
 * from the landing. `null` when nothing waits (no such crossing, Drive, or the time has passed).
 */
export function arrivalDelay(
  from: Route['space'],
  to: Route['space'],
  elapsed: number,
): number | null {
  let wait: number;
  if (to === 'landing' && from !== 'landing') wait = LEAVE.back - ARRIVE.card;
  else if (from === 'landing' && to !== 'landing' && to !== 'drive')
    wait = LEAVE[to].seconds - ARRIVE.panel;
  else return null;
  const left = wait - elapsed;
  return left > 0 ? left : null;
}

/**
 * Where the car starts its roll into the garage when Career is chosen on the landing: `roll`
 * metres out of the box along the way it faces (out of the opening), so it rolls back in.
 */
export function rollStart(): { x: number; z: number; heading: number } {
  const box = PLACE_BOXES[CAREER_BOX]!;
  return {
    x: box.x + Math.sin(box.heading) * LEAVE.roll,
    z: box.z + Math.cos(box.heading) * LEAVE.roll,
    heading: box.heading,
  };
}

/** An angle brought into −π to π. */
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How far the car reaches from its centre: to each side, and ahead and behind (metres). */
const CAR_REACH = { side: 1, ahead: 2.2 } as const;

/**
 * The arrival: where the camera starts when the site opens, before it comes down to the
 * first view. `back` metres from the name wall, out over the apron and the track, and `up`
 * metres high, looking at the middle of the garage's floor.
 */
export const ARRIVAL = { back: 34, up: 24 } as const;

/** The pose the camera starts from on arrival in Career or Drive; it then travels to that route's station. */
export function arrivalStation(ctx: StationContext): Station {
  const vista = stationFor({ space: 'drive' }, ctx);
  const focus: Vec3 = [GARAGE.x, 1, GARAGE.z];
  return {
    position: [
      Math.min(vista.position[0], NAME_WALL.x - ARRIVAL.back),
      ARRIVAL.up,
      vista.position[2],
    ],
    target: focus,
    focus,
  };
}
