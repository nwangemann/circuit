import { onPaved } from './layout.ts';
import { poseAt, trackLength, TRACK_HALF_WIDTH, type TrackPose } from './track.ts';

/**
 * The kerbs: red and white blocks laid along the edge of the track on the inside of every corner
 * tighter than `KERB.maxRadius`. Which stretches get one, and on which side, follows from the
 * curvature of the centre line; the scene only draws the pieces listed here.
 */
export const KERB = {
  /** Corners with a radius under this, metres, get a kerb. */
  maxRadius: 40,
  /** One block, metres: along the edge, high, across. */
  length: 1.6,
  height: 0.08,
  width: 0.9,
  /** Curvature is measured over this far either side of a point, metres, to smooth it. */
  window: 2,
  /** A run shorter than this many blocks is a wobble, not a corner, and gets none. */
  minPieces: 3,
} as const;

/** Distance from the centre line to the middle of a kerb: just outside the tarmac. */
export const KERB_OFFSET = TRACK_HALF_WIDTH + KERB.width / 2;

/** Centre-line step, metres, when walking a run. */
const STEP = 0.1;

export type Side = 'left' | 'right';

export interface KerbPiece {
  x: number;
  z: number;
  /** Heading along the edge, as the track's heading. */
  heading: number;
  side: Side;
  /** 0 for red, 1 for white; alternating along each run, starting red. */
  colour: 0 | 1;
}

function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

const a: TrackPose = { x: 0, z: 0, heading: 0 };
const b: TrackPose = { x: 0, z: 0, heading: 0 };

/**
 * Signed curvature of the centre line `d` metres after the start line, 1/metres: positive where
 * the track turns left (heading grows), negative where it turns right.
 */
export function curvatureAt(d: number): number {
  poseAt(d - KERB.window, a);
  poseAt(d + KERB.window, b);
  return wrap(b.heading - a.heading) / (2 * KERB.window);
}

/** The side a kerb goes on at `d`: the inside of a corner tighter than `KERB.maxRadius`, or none. */
export function kerbSideAt(d: number): Side | null {
  const k = curvatureAt(d);
  if (Math.abs(k) < 1 / KERB.maxRadius) return null;
  return k > 0 ? 'left' : 'right';
}

/** A point `KERB_OFFSET` to one side of the centre line at `d`. The car's left is (cos h, −sin h). */
function edgePoint(d: number, side: Side, out: TrackPose): TrackPose {
  poseAt(d, out);
  const s = side === 'left' ? KERB_OFFSET : -KERB_OFFSET;
  out.x += Math.cos(out.heading) * s;
  out.z -= Math.sin(out.heading) * s;
  return out;
}

interface Run {
  from: number;
  to: number;
  side: Side;
}

/** Stretches of the lap, by distance from the start line, that get a kerb. */
export function kerbRuns(): Run[] {
  const n = Math.round(trackLength / STEP);
  const sides: (Side | null)[] = [];
  for (let i = 0; i < n; i++) sides.push(kerbSideAt(i * STEP));
  // Start the walk where there is no kerb, so no run is split across the start line.
  let start = sides.indexOf(null);
  if (start < 0) start = 0;
  const runs: Run[] = [];
  let current: Run | null = null;
  for (let k = 0; k <= n; k++) {
    const i = (start + k) % n;
    const side = k === n ? null : sides[i]!;
    const d = (start + k) * STEP;
    if (current && side !== current.side) {
      runs.push(current);
      current = null;
    }
    if (side && !current) current = { from: d, to: d, side };
    if (current) current.to = d + STEP;
  }
  return runs;
}

/**
 * Every kerb block round the lap. Along each run the blocks are spaced by their length measured
 * on the kerb's own line, which is shorter than the centre line on the inside of a corner, so
 * they sit end to end without overlapping. Runs too short for `KERB.minPieces` are dropped,
 * and so are blocks on paved ground, where a link road meets the track.
 */
export function kerbPieces(): KerbPiece[] {
  const pieces: KerbPiece[] = [];
  const p = { x: 0, z: 0, heading: 0 };
  const q = { x: 0, z: 0, heading: 0 };
  for (const run of kerbRuns()) {
    const ends: [number, number][] = [];
    edgePoint(run.from, run.side, p);
    let startX = p.x;
    let startZ = p.z;
    let length = 0;
    for (let d = run.from + STEP; d <= run.to + 1e-9; d += STEP) {
      edgePoint(d, run.side, q);
      length += Math.hypot(q.x - p.x, q.z - p.z);
      p.x = q.x;
      p.z = q.z;
      if (length >= KERB.length) {
        ends.push([startX, startZ], [q.x, q.z]);
        startX = q.x;
        startZ = q.z;
        length = 0;
      }
    }
    const count = ends.length / 2;
    if (count < KERB.minPieces) continue;
    for (let i = 0; i < count; i++) {
      const [x0, z0] = ends[i * 2]!;
      const [x1, z1] = ends[i * 2 + 1]!;
      // Where a paved link joins the track, the kerb gives way to it.
      if (onPaved((x0 + x1) / 2, (z0 + z1) / 2)) continue;
      pieces.push({
        x: (x0 + x1) / 2,
        z: (z0 + z1) / 2,
        heading: Math.atan2(x1 - x0, z1 - z0),
        side: run.side,
        colour: (i % 2) as 0 | 1,
      });
    }
  }
  return pieces;
}
