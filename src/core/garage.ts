import { FASCIA, GARAGE } from './layout.ts';
import type { PaletteKey } from './palette.ts';

/**
 * The garage's parts, as numbers (docs/world.md, "The garage"). The garage is the first view:
 * the car stands in it nose-out under the visitor's name in light, between screens of content.
 *
 * Everything here is in the garage's own frame: the origin is on the ground at the garage's
 * middle, `x` runs across it, `y` up, and `z` from the back wall (negative) to the opening
 * (positive). The scene's group stands at `GARAGE` turned by `GARAGE_TURN`, which puts local +Z
 * on world −X (out of the opening) and local +X on world +Z (the right of the first view).
 */
export const GARAGE_TURN = -Math.PI / 2;

/** A point of the garage's frame on the world's ground, as [x, z]. */
export function garageToWorld(x: number, z: number): [number, number] {
  return [GARAGE.x - z, GARAGE.z + x];
}

/** A point on the world's ground in the garage's frame, as [x, z]: the inverse of `garageToWorld`. */
export function worldToGarage(x: number, z: number): [number, number] {
  return [z - GARAGE.z, GARAGE.x - x];
}

/** The ring painted on the floor round the career box: where the car stands, and turns. */
export const TURNTABLE = { r: 2.6, line: 0.12, y: 0.05, z: 2 };

const HALF_W = GARAGE.wide / 2;
const HALF_D = GARAGE.deep / 2;

/** The room inside the walls: half its width, where its back face and opening are, its height. */
export const ROOM = {
  halfX: HALF_W - GARAGE.wall,
  backZ: -HALF_D + GARAGE.wall,
  frontZ: HALF_D,
  high: GARAGE.high,
  /** Thickness of the dark liners on the inside of the walls and roof. */
  liner: 0.06,
} as const;

/** A box: its centre, its size, and its colour. */
export interface BoxPart {
  at: readonly [number, number, number];
  size: readonly [number, number, number];
  colour: PaletteKey;
}

/** A box part: its centre, its size and its colour. The bays use it too. */
export const box = (
  at: readonly [number, number, number],
  size: readonly [number, number, number],
  colour: PaletteKey,
): BoxPart => ({ at, size, colour });

/** The roof beams' places along the room, and their size. */
export const BEAMS = { z: [-4.5, -1.5, 1.5, 4.5], height: 0.35, depth: 0.3 } as const;

/** The centre lane on the floor: where the car stands and drives out. */
export const LANE = { width: 3.4, line: 0.1 } as const;

/**
 * The outline of the place area, painted on the floor: a white line this far inside the room's
 * walls and its opening. Stopping anywhere on the floor opens Career.
 */
export const AREA_LINE = { inset: 0.2, line: 0.15 } as const;

/** The four strips of the floor's outline: back, front, and the two sides between them. */
function areaOutline(): BoxPart[] {
  const { inset, line } = AREA_LINE;
  const halfX = ROOM.halfX - inset;
  const back = ROOM.backZ + inset;
  const front = ROOM.frontZ - inset;
  const sideDepth = front - back - 2 * line;
  const midZ = (back + front) / 2;
  return [
    box([0, 0.05, back + line / 2], [2 * halfX, 0.012, line], 'kerbWhite'),
    box([0, 0.05, front - line / 2], [2 * halfX, 0.012, line], 'kerbWhite'),
    box([-halfX + line / 2, 0.05, midZ], [line, 0.012, sideDepth], 'kerbWhite'),
    box([halfX - line / 2, 0.05, midZ], [line, 0.012, sideDepth], 'kerbWhite'),
  ];
}

/** Walls, roof, liners, floor and its paint, beams and fascia: everything solid-looking that never moves. */
export function shellBoxes(): BoxPart[] {
  const { halfX, backZ, high, liner } = ROOM;
  const wall = GARAGE.wall;
  const roomDepth = HALF_D - backZ;
  const midZ = (backZ + HALF_D) / 2;
  return [
    // Outside: back wall, two side walls, roof slab.
    box([0, high / 2, -HALF_D + wall / 2], [GARAGE.wide, high, wall], 'garageWall'),
    box([-HALF_W + wall / 2, high / 2, 0], [wall, high, GARAGE.deep], 'garageWall'),
    box([HALF_W - wall / 2, high / 2, 0], [wall, high, GARAGE.deep], 'garageWall'),
    box([0, high + 0.15, 0], [GARAGE.wide + 0.6, 0.3, GARAGE.deep + 0.6], 'carDark'),
    // Inside liners: the room is dark, so light reads as light.
    box([0, high / 2, backZ + liner / 2], [2 * halfX, high, liner], 'garageInner'),
    box([-halfX + liner / 2, high / 2, midZ], [liner, high, roomDepth], 'garageInner'),
    box([halfX - liner / 2, high / 2, midZ], [liner, high, roomDepth], 'garageInner'),
    box([0, high - liner / 2, midZ], [2 * halfX, liner, roomDepth], 'garageInner'),
    // Floor, the centre lane and its two lines.
    box([0, 0.02, midZ], [2 * halfX, 0.04, roomDepth], 'floor'),
    box([0, 0.045, midZ], [LANE.width, 0.01, roomDepth], 'tarmac'),
    box([-LANE.width / 2, 0.05, midZ], [LANE.line, 0.012, roomDepth], 'kerbWhite'),
    box([LANE.width / 2, 0.05, midZ], [LANE.line, 0.012, roomDepth], 'kerbWhite'),
    ...areaOutline(),
    // Roof beams and the fascia over the opening.
    ...BEAMS.z.map((z) =>
      box([0, high - BEAMS.height / 2, z], [2 * halfX, BEAMS.height, BEAMS.depth], 'carDark'),
    ),
    box([0, FASCIA.y, HALF_D], [FASCIA.width, FASCIA.height, 0.4], 'carDark'),
  ];
}

/** A screen on the back wall: its middle, its size, and its rectangle in the atlas, pixels. */
export interface ScreenPart {
  id: 'centre' | 'career' | 'laps' | 'skills' | 'projects';
  x: number;
  y: number;
  width: number;
  height: number;
  atlas: readonly [x: number, y: number, width: number, height: number];
}

/** The canvas all five screens are drawn into. */
export const SCREEN_ATLAS = { width: 2048, height: 1024 } as const;

const SIDE = { x: 6.85, width: 3.4, height: 1.9, upperY: 4.3, lowerY: 2.1 } as const;

export const SCREENS: readonly ScreenPart[] = [
  { id: 'centre', x: 0, y: 1.95, width: 7.2, height: 1.5, atlas: [0, 0, 1536, 320] },
  {
    id: 'career',
    x: -SIDE.x,
    y: SIDE.upperY,
    width: SIDE.width,
    height: SIDE.height,
    atlas: [0, 320, 630, 352],
  },
  {
    id: 'laps',
    x: -SIDE.x,
    y: SIDE.lowerY,
    width: SIDE.width,
    height: SIDE.height,
    atlas: [630, 320, 630, 352],
  },
  {
    id: 'skills',
    x: SIDE.x,
    y: SIDE.upperY,
    width: SIDE.width,
    height: SIDE.height,
    atlas: [0, 672, 630, 352],
  },
  {
    id: 'projects',
    x: SIDE.x,
    y: SIDE.lowerY,
    width: SIDE.width,
    height: SIDE.height,
    atlas: [630, 672, 630, 352],
  },
];

/** How far the screens' faces stand off the back liner, and how much larger their frames are. */
export const SCREEN_MOUNT = { off: 0.1, frame: 0.15, frameDepth: 0.08 } as const;

/** The z of the screens' faces. */
export const SCREEN_Z = ROOM.backZ + ROOM.liner + SCREEN_MOUNT.off;

/** The dark frame behind each screen. */
export function screenFrames(): BoxPart[] {
  const z = ROOM.backZ + ROOM.liner + SCREEN_MOUNT.frameDepth / 2;
  return SCREENS.map((s) =>
    box(
      [s.x, s.y, z],
      [
        s.width + 2 * SCREEN_MOUNT.frame,
        s.height + 2 * SCREEN_MOUNT.frame,
        SCREEN_MOUNT.frameDepth,
      ],
      'carDark',
    ),
  );
}

/**
 * The name in cube glyphs on the back wall: the hill sign's layout (`core/glyphs.ts`) scaled so
 * one pitch is `pitch` metres, its bottom at `baseY`, standing `off` the wall.
 */
export const WALL_NAME = { pitch: 0.16, baseY: 3.0, z: ROOM.backZ + ROOM.liner + 0.1 } as const;

/** The seven start lamps on the fascia's outer face, left to right as seen from outside. */
export const LAMPS = {
  count: 7,
  radius: 0.22,
  y: FASCIA.y,
  z: HALF_D + 0.22,
  /** Seen from outside (looking along −Z), left is −X: the first lamp is the leftmost. */
  x: Array.from({ length: 7 }, (_, i) => -FASCIA.lampSpan / 2 + (i * FASCIA.lampSpan) / 6),
  halo: 1.4,
} as const;

/** The monogram: on the fascia's outer face at both ends, and flat on the floor before the car. */
export const MONOGRAMS = {
  fascia: { x: 8, y: FASCIA.y, z: HALF_D + 0.205, size: 0.9 },
  floor: { x: 0, y: 0.06, z: 5.9, size: 1.3 },
} as const;

/** A strip or edge of light: a thin box in a bright colour. */
export function lightStrips(): BoxPart[] {
  const { halfX, backZ, high } = ROOM;
  const roomDepth = HALF_D - backZ;
  const midZ = (backZ + HALF_D) / 2;
  const foot = 0.08;
  const inside = halfX - ROOM.liner - foot / 2;
  return [
    // The foot of both side walls and the back wall.
    box([-inside, foot / 2 + 0.04, midZ], [foot, foot, roomDepth], 'accent'),
    box([inside, foot / 2 + 0.04, midZ], [foot, foot, roomDepth], 'accent'),
    box([0, foot / 2 + 0.04, backZ + ROOM.liner + foot / 2], [2 * inside, foot, foot], 'accent'),
    // Under each roof beam.
    ...BEAMS.z.map((z) =>
      box([0, high - BEAMS.height - 0.03, z], [2 * halfX - 0.8, 0.06, 0.12], 'signWarm'),
    ),
    // Round the opening: up each side and under the fascia.
    box([-halfX - 0.1, high / 2, HALF_D + 0.05], [0.1, high, 0.1], 'liveryAccent'),
    box([halfX + 0.1, high / 2, HALF_D + 0.05], [0.1, high, 0.1], 'liveryAccent'),
    box([0, FASCIA.y - FASCIA.height / 2 - 0.04, HALF_D], [2 * halfX, 0.08, 0.1], 'liveryAccent'),
    ...propEdges(),
  ];
}

/** The halos: soft sheets of glow that face the opening, this size, at this strength. */
export const HALO = { width: 3.6, height: 1.3, opacity: 0.4 } as const;

/** Where the soft halos sit, as x, y, z, and which colour each takes. */
export function haloSpots(): { at: readonly [number, number, number]; colour: PaletteKey }[] {
  const y = ROOM.high - BEAMS.height - 0.1;
  return [
    ...BEAMS.z.flatMap((z) =>
      [-5.5, 0, 5.5].map((x) => ({ at: [x, y, z] as const, colour: 'signWarm' as const })),
    ),
    { at: [-ROOM.halfX + 0.3, 0.2, ROOM.backZ + 0.3], colour: 'accent' },
    { at: [ROOM.halfX - 0.3, 0.2, ROOM.backZ + 0.3], colour: 'accent' },
  ];
}

/** The one point light in the room. */
export const ROOM_LIGHT = { at: [0, 4.6, 1], intensity: 60, distance: 16, decay: 2 } as const;

/** The props stay this far from the room's centre line, so the lane is clear to drive. */
export const PROP_CLEAR = 4;

/** The tool cabinets, under the side screens against the back wall. */
export const CABINET = { width: 1.6, height: 1.1, depth: 0.6 } as const;
const CABINET_Z = ROOM.backZ + ROOM.liner + CABINET.depth / 2 + 0.2;

/** The tyre stacks: where each stands, and one tyre's size. Three tyres to a stack. */
export const TYRES = {
  radius: 0.5,
  height: 0.42,
  perStack: 3,
  stacks: [
    [-8, 0.5],
    [-8, 1.7],
    [8, -1],
  ],
} as const satisfies {
  radius: number;
  height: number;
  perStack: number;
  stacks: readonly (readonly [number, number])[];
};

/** The spare front wing on its stand. */
export const SPARE_WING = { x: -7.6, z: 4, standHeight: 0.9 } as const;

/** The table, and the outline of the circuit that turns over it. */
export const TABLE = {
  x: 6.9,
  z: 2.6,
  width: 1.6,
  height: 0.8,
  depth: 2.4,
  /** The outline: how wide it is, how high its middle floats, and seconds for one turn. */
  outline: { across: 2, y: 1.6, period: 24, every: 6 },
} as const;

/** The props' solid shapes (the tyres are cylinders: see `TYRES`). */
export function propBoxes(): BoxPart[] {
  const w = SPARE_WING;
  return [
    ...[-SIDE.x, SIDE.x].map((x) =>
      box(
        [x, CABINET.height / 2, CABINET_Z],
        [CABINET.width, CABINET.height, CABINET.depth],
        'carDark',
      ),
    ),
    box([w.x, w.standHeight / 2, w.z], [0.1, w.standHeight, 0.1], 'carDark'),
    box([w.x, w.standHeight + 0.04, w.z], [0.5, 0.08, 1.9], 'liveryAccent'),
    box([w.x, w.standHeight + 0.12, w.z - 0.95], [0.5, 0.3, 0.06], 'livery'),
    box([w.x, w.standHeight + 0.12, w.z + 0.95], [0.5, 0.3, 0.06], 'livery'),
    box([TABLE.x, TABLE.height / 2, TABLE.z], [TABLE.width, TABLE.height, TABLE.depth], 'carDark'),
  ];
}

/** The lit edges on the props. */
function propEdges(): BoxPart[] {
  const top = TABLE.height + 0.02;
  const hx = TABLE.width / 2;
  const hz = TABLE.depth / 2;
  return [
    ...[-SIDE.x, SIDE.x].map((x) =>
      box(
        [x, CABINET.height + 0.02, CABINET_Z + CABINET.depth / 2],
        [CABINET.width, 0.04, 0.04],
        'liveryAccent',
      ),
    ),
    box([TABLE.x, top, TABLE.z - hz], [TABLE.width, 0.04, 0.04], 'accent'),
    box([TABLE.x, top, TABLE.z + hz], [TABLE.width, 0.04, 0.04], 'accent'),
    box([TABLE.x - hx, top, TABLE.z], [0.04, 0.04, TABLE.depth], 'accent'),
    box([TABLE.x + hx, top, TABLE.z], [0.04, 0.04, TABLE.depth], 'accent'),
  ];
}

/** The footprint of every prop on the floor, as [minX, maxX, minZ, maxZ], for the tests. */
export function propFootprints(): [number, number, number, number][] {
  const boxes = propBoxes().map((b): [number, number, number, number] => [
    b.at[0] - b.size[0] / 2,
    b.at[0] + b.size[0] / 2,
    b.at[2] - b.size[2] / 2,
    b.at[2] + b.size[2] / 2,
  ]);
  const tyres = TYRES.stacks.map(([x, z]): [number, number, number, number] => [
    x - TYRES.radius,
    x + TYRES.radius,
    z - TYRES.radius,
    z + TYRES.radius,
  ]);
  return [...boxes, ...tyres];
}
