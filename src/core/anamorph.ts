import { GLYPHS, GLYPH_COLS, GLYPH_ROWS } from './glyphs.ts';
import { seededRandom } from './sky.ts';

/**
 * An anamorphic image: flat bars hung at different depths so that from one point, the eye, they
 * line up into a picture, and from anywhere else they are scattered. Each bar lies on the ray
 * from the eye through its place in the picture, and is scaled by its distance, so from the eye
 * it covers exactly its part. The picture here is the monogram's letters in the name sign's
 * block glyphs. Pure maths; `scene/Monogram.tsx` draws the bars.
 */

/** A point in the world: x, height, z. */
type Point = readonly [x: number, y: number, z: number];

export const ANAMORPH = {
  /** Upright slats a lit cell of a glyph is cut into, side by side. */
  perCell: 2,
  /** The share of its slot a slat fills across; the rest is the gap to the next. */
  fill: 0.8,
  /** Empty cells between two letters. */
  letterGap: 2,
} as const;

/** One piece of the picture: its middle and size in metres, from the picture's centre-bottom. */
export interface Slat {
  u: number;
  v: number;
  width: number;
  height: number;
}

/** The picture's width in metres for a number of letters at a height. */
export function monogramWidth(letters: number, height: number): number {
  const cols = letters * GLYPH_COLS + Math.max(0, letters - 1) * ANAMORPH.letterGap;
  return (cols * height) / GLYPH_ROWS;
}

/**
 * The letters as slats: every lit cell of each letter's glyph cut into `perCell` upright slats
 * a whole cell tall, so a column of lit cells reads as one stroke. `height` is the letters'
 * height in metres; `u` grows to the right as the picture is read.
 */
export function monogramSlats(letters: string, height: number): Slat[] {
  const cell = height / GLYPH_ROWS;
  const slot = cell / ANAMORPH.perCell;
  const width = monogramWidth(letters.length, height);
  const slats: Slat[] = [];
  [...letters].forEach((letter, k) => {
    const glyph = GLYPHS[letter];
    if (!glyph) throw new Error(`No glyph for "${letter}"`);
    for (let row = 0; row < GLYPH_ROWS; row++) {
      for (let col = 0; col < GLYPH_COLS; col++) {
        if (glyph[row]![col] !== '#') continue;
        const left = (k * (GLYPH_COLS + ANAMORPH.letterGap) + col) * cell - width / 2;
        for (let s = 0; s < ANAMORPH.perCell; s++) {
          slats.push({
            u: left + (s + 0.5) * slot,
            v: (GLYPH_ROWS - 1 - row + 0.5) * cell,
            width: slot * ANAMORPH.fill,
            height: cell,
          });
        }
      }
    }
  });
  return slats;
}

/** Where the picture is and where it is read from. */
export interface AnamorphSetup {
  /** The point the bars line up from. */
  eye: Point;
  /** The middle of the picture's foot, on the ground: the picture stands upright over it, square to the eye. */
  foot: { x: number; z: number };
  /** How far the picture's bottom edge is above the ground. */
  baseY: number;
  /** Metres of depth the bars are spread over, half in front of the picture's plane and half behind. */
  spread: number;
  seed: number;
}

/** A bar in the world: its middle, its size, and its distance from the eye as a share of its slat's. */
export interface Bar {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
}

/** The picture's frame: the unit vector from its foot toward the eye, and its distance. */
function frame(setup: Readonly<AnamorphSetup>): { nx: number; nz: number; distance: number } {
  const dx = setup.eye[0] - setup.foot.x;
  const dz = setup.eye[2] - setup.foot.z;
  const distance = Math.hypot(dx, dz);
  if (distance === 0) throw new Error('anamorph: the eye stands on the picture');
  return { nx: dx / distance, nz: dz / distance, distance };
}

/** The heading the picture and every bar face: toward the eye. 0 faces +Z and grows toward +X. */
export function anamorphFacing(setup: Readonly<AnamorphSetup>): number {
  const { nx, nz } = frame(setup);
  return Math.atan2(nx, nz);
}

/** Where a point of the picture is in the world. To the reader's right of facing (nx, nz) is (nz, −nx). */
function onPicture(setup: Readonly<AnamorphSetup>, u: number, v: number, nx: number, nz: number) {
  return [setup.foot.x + nz * u, setup.baseY + v, setup.foot.z - nx * u] as const;
}

/**
 * A bar for every slat, in the slats' order. Each is moved along the ray from the eye through
 * its slat to its own depth and scaled by it. The depths are evenly spaced over `spread` and
 * dealt out in a shuffled order, so neighbours in the picture are far apart in depth.
 */
export function anamorphBars(slats: readonly Slat[], setup: Readonly<AnamorphSetup>): Bar[] {
  const { nx, nz, distance } = frame(setup);
  const random = seededRandom(setup.seed);
  const rank = slats.map((_, i) => i);
  for (let i = rank.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rank[i], rank[j]] = [rank[j]!, rank[i]!];
  }
  const [ex, ey, ez] = setup.eye;
  return slats.map((slat, i) => {
    const depth = 1 + (setup.spread / distance) * ((rank[i]! + 0.5) / slats.length - 0.5);
    const [px, py, pz] = onPicture(setup, slat.u, slat.v, nx, nz);
    return {
      x: ex + (px - ex) * depth,
      y: ey + (py - ey) * depth,
      z: ez + (pz - ez) * depth,
      width: slat.width * depth,
      height: slat.height * depth,
      depth,
    };
  });
}

/** How far the bars are from lining up, seen from a point: metres in the picture's plane. */
export interface Misalignment {
  mean: number;
  max: number;
}

/**
 * Seen from `from`, where each bar's middle falls on the picture's plane, against where its
 * slat is. Nothing from the eye; a bar's width or more from well to one side.
 */
export function misalignment(
  bars: readonly Bar[],
  slats: readonly Slat[],
  setup: Readonly<AnamorphSetup>,
  from: Point,
): Misalignment {
  const { nx, nz } = frame(setup);
  let sum = 0;
  let max = 0;
  bars.forEach((bar, i) => {
    const slat = slats[i]!;
    const [px, py, pz] = onPicture(setup, slat.u, slat.v, nx, nz);
    // The ray from `from` through the bar meets the plane through the foot, square to (nx, nz).
    const toward = (bar.x - from[0]) * nx + (bar.z - from[2]) * nz;
    const reach = (setup.foot.x - from[0]) * nx + (setup.foot.z - from[2]) * nz;
    const s = reach / toward;
    const off =
      toward < 0 && s > 0
        ? Math.hypot(
            from[0] + (bar.x - from[0]) * s - px,
            from[1] + (bar.y - from[1]) * s - py,
            from[2] + (bar.z - from[2]) * s - pz,
          )
        : Infinity;
    sum += off;
    max = Math.max(max, off);
  });
  return { mean: bars.length > 0 ? sum / bars.length : 0, max };
}
