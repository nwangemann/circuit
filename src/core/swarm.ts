import { GLYPHS, GLYPH_COLS, GLYPH_ROWS } from './glyphs.ts';
import { SIGN } from './layout.ts';
import { OVERTURE } from './overture.ts';
import { poseAt, trackLength } from './track.ts';

/**
 * The swarm of the opening show (`dev/show-proposal.md`): one point of light for each cube of
 * the visitor's name. It sits unlit along the track, lifts into a ribbon over the circuit as the
 * pulse passes, streams north to the hill and gathers as the monogram, then drops into the
 * name, each drone into its own cube. Pure: where a drone is at any moment is a function of the
 * show's levels (`Overture.swarm`), so the shader and the tests use the same formulas and
 * skipping is just asking for the end.
 */
export const SWARM = {
  /** The ribbon's three heights over the center line, meters, in turn from drone to drone. */
  lanes: [15, 22.5, 30],
  /** A drone waiting on the track, meters up. */
  ground: 0.6,
  /**
   * The monogram: its height (seven cells), the height of its base, its middle and the plane it
   * hangs in. It hangs a little left of the name so the camera on its way down, which looks left of
   * the name, has it whole on a phone.
   */
  monogram: { height: 30, baseY: 34, x: SIGN.x - 7, z: SIGN.z },
  /** How long each drone takes over its own flight in each stage, seconds. */
  flight: { lift: OVERTURE.swarm.rise, form: 0.6, drop: 0.5 },
  /** How high a drone arches over the straight line from the ribbon to the monogram, meters. */
  arch: 14,
  /** How each point is drawn: its size in meters, the most pixels it may cover, and its glow. */
  look: { size: 1.8, maxPixels: 18, strength: 2.2 },
  /** A landed drone fades out over the last `fade` of its drop. */
  fade: 0.25,
} as const;

/** Where each stage's levels run from, and for how long, seconds. */
export const STAGES = {
  // From the pulse setting off until the last drone's rise is over.
  lift: {
    from: OVERTURE.pulse.from,
    span: OVERTURE.pulse.to - OVERTURE.pulse.from + SWARM.flight.lift,
  },
  form: OVERTURE.swarm.form,
  drop: OVERTURE.swarm.drop,
} as const;

/** The swarm's formations, one point per drone, `x, y, z` each. Drone `d` is cube `order[d]`. */
export interface Formations {
  count: number;
  /** Over the track, the ribbon. */
  track: Float32Array;
  /** The same drones waiting on the track's center line. */
  ground: Float32Array;
  /** The monogram. */
  monogram: Float32Array;
  /** The name's cubes, in the world. */
  name: Float32Array;
  /** Which cube each drone becomes: the cubes in reading order. */
  order: Uint16Array;
  /** Each drone's turn, 0 to 1, the same for the lap, the stream and the drop. */
  turn: Float32Array;
}

/**
 * Builds the three formations for the cubes of a name (`signCubes`: `x, y, u` per cube, from
 * the sign's center-bottom) and its monogram letters. Every formation is sorted the same way
 * (along the lap, left to right, and the name's two lines top first), so drone `d` stays near
 * drone `d + 1` all the way and the paths do not cross.
 */
export function buildSwarm(cubes: Float32Array, letters: string): Formations {
  const count = cubes.length / 3;
  const top = Math.max(0, ...Array.from({ length: count }, (_, i) => cubes[i * 3 + 1]!));
  const lineOf = (i: number) => (cubes[i * 3 + 1]! > top / 2 ? 0 : 1);
  const order = Uint16Array.from({ length: count }, (_, i) => i).toSorted(
    (a, b) =>
      lineOf(a) - lineOf(b) ||
      cubes[a * 3]! - cubes[b * 3]! ||
      cubes[b * 3 + 1]! - cubes[a * 3 + 1]!,
  );

  const name = new Float32Array(count * 3);
  const track = new Float32Array(count * 3);
  const ground = new Float32Array(count * 3);
  const turn = new Float32Array(count);
  const pose = { x: 0, z: 0, heading: 0 };
  for (let d = 0; d < count; d++) {
    const c = order[d]!;
    name.set([SIGN.x + cubes[c * 3]!, SIGN.baseY + cubes[c * 3 + 1]!, SIGN.z], d * 3);
    turn[d] = (d + 0.5) / count;
    poseAt(turn[d]! * trackLength, pose);
    track.set([pose.x, SWARM.lanes[d % SWARM.lanes.length]!, pose.z], d * 3);
    ground.set([pose.x, SWARM.ground, pose.z], d * 3);
  }
  return { count, track, ground, monogram: monogramPoints(letters, count), name, order, turn };
}

/**
 * `count` points filling the letters' cells, a block-letter monogram hanging over the hill: the
 * cells in columns left to right and top to bottom, the drones dealt out to them evenly in that
 * order, each cell's drones on a small grid.
 */
function monogramPoints(letters: string, count: number): Float32Array {
  const cell = SWARM.monogram.height / GLYPH_ROWS;
  const cols = letters.length * GLYPH_COLS + (letters.length - 1) * SIGN.letterGap;
  const cells: { col: number; row: number }[] = [];
  for (let col = 0; col < cols; col++) {
    const k = Math.floor(col / (GLYPH_COLS + SIGN.letterGap));
    const within = col - k * (GLYPH_COLS + SIGN.letterGap);
    const glyph = GLYPHS[letters[k] ?? ' '];
    if (!glyph || within >= GLYPH_COLS) continue;
    for (let row = 0; row < GLYPH_ROWS; row++) {
      if (glyph[row]![within] === '#') cells.push({ col, row });
    }
  }
  const out = new Float32Array(count * 3);
  if (cells.length === 0) return out;
  let d = 0;
  for (let j = 0; j < cells.length; j++) {
    const upTo = Math.floor(((j + 1) * count) / cells.length);
    const n = upTo - d;
    const grid = Math.ceil(Math.sqrt(n));
    const step = (cell * 0.8) / grid;
    for (let k = 0; k < n; k++, d++) {
      const sx = Math.floor(k / grid);
      const sy = k % grid;
      const { col, row } = cells[j]!;
      out[d * 3] = SWARM.monogram.x + (col - (cols - 1) / 2) * cell + (sx - (grid - 1) / 2) * step;
      out[d * 3 + 1] =
        SWARM.monogram.baseY +
        (GLYPH_ROWS - 1 - row) * cell +
        cell / 2 -
        (sy - (grid - 1) / 2) * step;
      out[d * 3 + 2] = SWARM.monogram.z;
    }
  }
  return out;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (u: number) => u * u * (3 - 2 * u);

/**
 * How far along its own flight a drone is, 0 to 1, in a stage whose level is `level` (0 to 1
 * over `span` seconds). The drone starts `turn` of the way through the time left over after one
 * flight, so the first drone leaves first and the last arrives as the stage ends.
 */
export function flightOf(level: number, span: number, flight: number, turn: number): number {
  return clamp01((level * span - turn * (span - flight)) / flight);
}

/** The levels `Overture.swarm` holds. */
export interface SwarmLevels {
  lift: number;
  form: number;
  drop: number;
}

/** Where drone `d` is, `x, y, z` into `out`. Allocates nothing. */
export function dronePosition(
  f: Formations,
  d: number,
  levels: SwarmLevels,
  out: [number, number, number],
): [number, number, number] {
  const i = d * 3;
  const turn = f.turn[d]!;
  // Rises as the pulse reaches its place on the lap: its turn is its place on the lap.
  const lifted = ease(flightOf(levels.lift, STAGES.lift.span, SWARM.flight.lift, turn));
  const form = ease(flightOf(levels.form, STAGES.form.span, SWARM.flight.form, turn));
  const dropped = flightOf(levels.drop, STAGES.drop.span, SWARM.flight.drop, turn);
  const fall = dropped * dropped;
  for (let k = 0; k < 3; k++) {
    const ribbon = f.ground[i + k]! + (f.track[i + k]! - f.ground[i + k]!) * lifted;
    const gathered = ribbon + (f.monogram[i + k]! - ribbon) * form;
    out[k] = gathered + (f.name[i + k]! - gathered) * fall;
  }
  out[1] += SWARM.arch * Math.sin(Math.PI * form) * (1 - fall);
  return out;
}

/** How bright drone `d` is: dark on the ground, lit as it lifts, gone once it has landed. */
export function droneBrightness(f: Formations, d: number, levels: SwarmLevels): number {
  const turn = f.turn[d]!;
  const lit = flightOf(levels.lift, STAGES.lift.span, SWARM.flight.lift, turn);
  const dropped = flightOf(levels.drop, STAGES.drop.span, SWARM.flight.drop, turn);
  return lit * (1 - ease(clamp01((dropped - (1 - SWARM.fade)) / SWARM.fade)));
}

/**
 * The share of the name's cubes whose drone has landed, in reading order, for a drop level:
 * the cube lights as its drone arrives. 0 until the first has landed, 1 when the last has.
 */
export function landedShare(drop: number): number {
  const { span } = STAGES.drop;
  const { drop: flight } = SWARM.flight;
  return clamp01((drop * span - flight) / (span - flight));
}
