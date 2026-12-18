import { SIGN } from './layout.ts';

/**
 * The name sign's block letters, and the digits of the year gates: each a 5 × 7 grid, seven rows of five, top row first, `#` lit.
 * Pure data and layout; `scene/NameSign.tsx` draws them as cubes.
 */
export const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#.#.#', '#..##', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};

export const GLYPH_COLS = 5;
export const GLYPH_ROWS = 7;

/**
 * The sign's lines, top first: the first word on top and the rest below. One word gives one
 * line.
 */
export function signLines(name: string): string[] {
  const words = name.trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return words;
  return [words[0]!, words.slice(1).join(' ')];
}

/** A line's width in pitches, from its first column to its last. */
function lineColumns(line: string): number {
  return line.length * GLYPH_COLS + (line.length - 1) * SIGN.letterGap;
}

/** The widest line's extent in metres, from the outer face of its first cube to its last. */
export function signWidth(lines: readonly string[]): number {
  const cols = Math.max(0, ...lines.map(lineColumns));
  return cols > 0 ? (cols - 1) * SIGN.pitch + SIGN.cube : 0;
}

/** The sign's height in metres, from the bottom face of the lowest cube to the top of the highest. */
export function signHeight(lines: readonly string[]): number {
  if (lines.length === 0) return 0;
  const rows = lines.length * GLYPH_ROWS + (lines.length - 1) * SIGN.lineGap;
  return (rows - 1) * SIGN.pitch + SIGN.cube;
}

/**
 * Every lit cube of the sign, as x, y, u per cube: x and y are the cube's centre in metres from
 * the sign's centre-bottom (x grows to the right as seen from the front, +X), and u runs from 0
 * at the sign's left edge to 1 at its right, for the sweep. Each line is centred.
 */
export function signCubes(lines: readonly string[]): Float32Array {
  const width = signWidth(lines);
  const out: number[] = [];
  lines.forEach((line, li) => {
    const cols = lineColumns(line);
    // Rows counted up from the bottom of the lowest line.
    const lineBase = (lines.length - 1 - li) * (GLYPH_ROWS + SIGN.lineGap);
    for (let k = 0; k < line.length; k++) {
      const glyph = GLYPHS[line[k]!];
      if (!glyph) throw new Error(`No glyph for "${line[k]}"`);
      for (let row = 0; row < GLYPH_ROWS; row++) {
        for (let col = 0; col < GLYPH_COLS; col++) {
          if (glyph[row]![col] !== '#') continue;
          const column = k * (GLYPH_COLS + SIGN.letterGap) + col;
          const x = (column - (cols - 1) / 2) * SIGN.pitch;
          const y = (lineBase + GLYPH_ROWS - 1 - row) * SIGN.pitch + SIGN.cube / 2;
          out.push(x, y, (x + width / 2) / width);
        }
      }
    }
  });
  return Float32Array.from(out);
}

/** The x of each letter's centre on a line, metres from the sign's centre. */
export function letterCentres(line: string): number[] {
  const cols = lineColumns(line);
  return Array.from(
    { length: line.length },
    (_, k) =>
      (k * (GLYPH_COLS + SIGN.letterGap) + (GLYPH_COLS - 1) / 2 - (cols - 1) / 2) * SIGN.pitch,
  );
}

/** The band of light that crosses the sign: its width in `u`, travel time and rest, seconds. */
export const SWEEP = { width: 0.18, travel: 5, rest: 2 } as const;

/** Where the sweep's middle is at time `t`, in `u`, or `null` while it rests off the sign. */
export function sweepCentre(t: number): number | null {
  const period = SWEEP.travel + SWEEP.rest;
  const phase = ((t % period) + period) % period;
  if (phase >= SWEEP.travel) return null;
  return -SWEEP.width + (1 + 2 * SWEEP.width) * (phase / SWEEP.travel);
}

/** How lit the sweep makes a cube at `u` when its middle is at `centre`: 1 there, 0 a width away. */
export function sweepAt(u: number, centre: number | null): number {
  if (centre === null) return 0;
  const d = Math.abs(u - centre) / SWEEP.width;
  return d >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * d);
}

/** A cube's brightness for a sweep value; under reduced motion every cube holds `SIGN_STILL`. */
export function cubeBrightness(sweep: number): number {
  return 0.72 + 0.28 * sweep;
}

export const SIGN_STILL = 0.85;
