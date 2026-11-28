import type { BoxPart } from './garage.ts';
import type { PaletteKey } from './palette.ts';

/**
 * One project bay's parts, as numbers (docs/world.md, "The paddock"). All six bays are the same.
 * A bay is built in its own frame: the origin on the ground at its middle, `x` across, `y` up,
 * and its open front toward +Z; `bayPlacement(i)` in `layout.ts` stands and turns each one.
 */
export const BAY = {
  width: 6,
  height: 4,
  depth: 5,
  wall: 0.25,
  /** The roof's overhang past the walls, and its thickness. */
  overhang: 0.25,
  roof: 0.25,
  /** Thickness of the dark liners inside the walls. */
  liner: 0.05,
} as const;

/** The plinth the project's model stands on, and the ring of light round its top edge. */
export const PLINTH = { radius: 1.1, height: 0.5, ring: 1.15, tube: 0.04 } as const;

/** The models fit a cube this size and stand on the plinth scaled by this. */
export const MODEL = { cube: 1.2, scale: 1.5 } as const;

/** The name board on the roof's front edge. `textInset` is the margin round the text plane. */
export const BAY_BOARD = {
  width: 4.4,
  height: 0.7,
  depth: 0.08,
  textInset: 0.06,
  /** The board's cell in the atlas, in pixels. */
  cell: { width: 704, height: 96 },
} as const;

const HALF_W = BAY.width / 2;
const HALF_D = BAY.depth / 2;

/** Where the board's middle is in the bay's frame: standing on the roof's front edge. */
export const BAY_BOARD_AT: readonly [number, number, number] = [
  0,
  BAY.height + BAY.roof + BAY_BOARD.height / 2,
  HALF_D + BAY.overhang - BAY_BOARD.depth / 2,
];

const box = (
  at: readonly [number, number, number],
  size: readonly [number, number, number],
  colour: PaletteKey,
): BoxPart => ({ at, size, colour });

/** The bay's solid-looking parts: walls, liners, roof, floor and the board's backing. */
export function bayBoxes(): BoxPart[] {
  const { height, wall, overhang, roof, liner } = BAY;
  return [
    box([0, height / 2, -HALF_D + wall / 2], [BAY.width, height, wall], 'garageWall'),
    box([-HALF_W + wall / 2, height / 2, 0], [wall, height, BAY.depth], 'garageWall'),
    box([HALF_W - wall / 2, height / 2, 0], [wall, height, BAY.depth], 'garageWall'),
    box(
      [0, height + roof / 2, 0],
      [BAY.width + 2 * overhang, roof, BAY.depth + 2 * overhang],
      'carDark',
    ),
    // Dark inside, as the garage is, so the model and its light stand out.
    box(
      [0, height / 2, -HALF_D + wall + liner / 2],
      [BAY.width - 2 * wall, height, liner],
      'garageInner',
    ),
    box(
      [-HALF_W + wall + liner / 2, height / 2, wall / 2],
      [liner, height, BAY.depth - wall],
      'garageInner',
    ),
    box(
      [HALF_W - wall - liner / 2, height / 2, wall / 2],
      [liner, height, BAY.depth - wall],
      'garageInner',
    ),
    box([0, 0.02, wall / 2], [BAY.width - 2 * wall, 0.04, BAY.depth - wall], 'floor'),
    box(BAY_BOARD_AT, [BAY_BOARD.width, BAY_BOARD.height, BAY_BOARD.depth], 'carDark'),
  ];
}

/** The bay's strips of light: under the roof's front edge and down the two front corners. */
export function bayStrips(): BoxPart[] {
  const { height, wall } = BAY;
  return [
    box([0, height - 0.05, HALF_D - 0.05], [BAY.width - 2 * wall, 0.07, 0.08], 'signWarm'),
    box([-HALF_W + wall / 2, height / 2, HALF_D + 0.03], [0.08, height, 0.06], 'accent'),
    box([HALF_W - wall / 2, height / 2, HALF_D + 0.03], [0.08, height, 0.06], 'accent'),
  ];
}
