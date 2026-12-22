/**
 * The circuit's center line. A closed loop through fifteen control points, smoothed with a
 * uniform Catmull-Rom curve and sampled once at module load. Everything that needs to know
 * where the track is (the tarmac, the car's surface, the test driver, the mini-map) reads the
 * samples here. Pure numbers: no three, no DOM.
 *
 * One unit is one meter. Points are `[x, z]`. A heading is an angle in radians: 0 faces +Z and
 * it grows toward +X, so forward is `(sin h, cos h)`. Distances along the lap are measured from
 * the start line, in the direction the lap is driven.
 */

/** The control points, as `[x, z]`, in the order they are driven. */
export const TRACK_POINTS = [
  [70, 40],
  [70, -10],
  [70, -58],
  [50, -86],
  [10, -92],
  [-28, -74],
  [-48, -42],
  [-80, -22],
  [-96, 10],
  [-80, 44],
  [-46, 56],
  [-14, 40],
  [10, 50],
  [34, 78],
  [60, 74],
] as const satisfies readonly (readonly [x: number, z: number])[];

/** Half the width of the tarmac ribbon: the track is 11 m wide. */
export const TRACK_HALF_WIDTH = 5.5;

/** Samples between one control point and the next: 600 round the lap, under a meter apart. */
export const SAMPLES_PER_SPAN = 40;

/** The start line is the sample nearest this point on the main straight. */
const START_NEAR = [70, 30] as const;

/** The car starts this far before the start line. */
const GRID_BACK = 8;

export interface TrackSamples {
  /** How many samples there are. Sample 0 is the start line. */
  count: number;
  /** `x, z` of each sample, in lap order. */
  xz: Float32Array;
  /** Heading of the curve's tangent at each sample, in (−π, π]. */
  heading: Float32Array;
  /**
   * Distance along the lap from the start line to each sample, with one more entry at the end
   * for the whole lap (`count + 1` entries), so segment `i` runs from entry `i` to `i + 1`.
   */
  cumulative: Float32Array;
}

/** A point on the center line and the direction of travel there. */
export interface TrackPose {
  x: number;
  z: number;
  heading: number;
}

/** The answer of `nearestOnTrack`. */
export interface TrackNearest {
  /** The nearest sample. */
  index: number;
  /** Meters from the point to the center line. */
  distance: number;
  /** Distance along the lap, from the start line, of the closest place on the center line. */
  along: number;
}

/** Wraps an angle to (−π, π]. */
function wrapAngle(a: number): number {
  const w = Math.atan2(Math.sin(a), Math.cos(a));
  return w <= -Math.PI ? Math.PI : w;
}

/** One coordinate of the uniform Catmull-Rom curve between `b` and `c`. */
function spline(a: number, b: number, c: number, d: number, t: number): number {
  return (
    0.5 *
    (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3)
  );
}

/** Its derivative with respect to `t`. */
function splineSlope(a: number, b: number, c: number, d: number, t: number): number {
  return (
    0.5 * (-a + c + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (-a + 3 * b - 3 * c + d) * t * t)
  );
}

function controlPoint(i: number): readonly [number, number] {
  const n = TRACK_POINTS.length;
  return TRACK_POINTS[((i % n) + n) % n]!;
}

function buildTrack(): { samples: TrackSamples; length: number } {
  const count = TRACK_POINTS.length * SAMPLES_PER_SPAN;
  const rawXz = new Float64Array(count * 2);
  const rawHeading = new Float64Array(count);
  for (let span = 0; span < TRACK_POINTS.length; span++) {
    const a = controlPoint(span - 1);
    const b = controlPoint(span);
    const c = controlPoint(span + 1);
    const d = controlPoint(span + 2);
    for (let s = 0; s < SAMPLES_PER_SPAN; s++) {
      const t = s / SAMPLES_PER_SPAN;
      const k = span * SAMPLES_PER_SPAN + s;
      rawXz[k * 2] = spline(a[0], b[0], c[0], d[0], t);
      rawXz[k * 2 + 1] = spline(a[1], b[1], c[1], d[1], t);
      rawHeading[k] = wrapAngle(
        Math.atan2(splineSlope(a[0], b[0], c[0], d[0], t), splineSlope(a[1], b[1], c[1], d[1], t)),
      );
    }
  }

  // Sample 0 is the start line, so distances along the lap count from it.
  let start = 0;
  let best = Infinity;
  for (let k = 0; k < count; k++) {
    const gap = Math.hypot(rawXz[k * 2]! - START_NEAR[0], rawXz[k * 2 + 1]! - START_NEAR[1]);
    if (gap < best) {
      best = gap;
      start = k;
    }
  }

  const xz = new Float32Array(count * 2);
  const heading = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const k = (start + i) % count;
    xz[i * 2] = rawXz[k * 2]!;
    xz[i * 2 + 1] = rawXz[k * 2 + 1]!;
    heading[i] = rawHeading[k]!;
  }

  const cumulative = new Float32Array(count + 1);
  let length = 0;
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    length += Math.hypot(xz[j * 2]! - xz[i * 2]!, xz[j * 2 + 1]! - xz[i * 2 + 1]!);
    cumulative[i + 1] = length;
  }
  return { samples: { count, xz, heading, cumulative }, length: cumulative[count]! };
}

const built = buildTrack();

/** The center line, sampled. Built once; treat it as read-only. */
export const TRACK: Readonly<TrackSamples> = built.samples;

/** Meters round one lap of the center line. */
export const trackLength: number = built.length;

/**
 * The point on the center line `distanceAlongLap` meters after the start line, and the heading
 * of travel there. Any distance works: more than a lap wraps round, and a negative one is that
 * far before the start line. Writes into `out` and returns it.
 */
export function poseAt<T extends TrackPose>(distanceAlongLap: number, out: T): T {
  const { count, xz, heading, cumulative } = TRACK;
  let d = distanceAlongLap % trackLength;
  if (d < 0) d += trackLength;
  if (d >= trackLength) d = 0;

  // The last segment that starts at or before `d`.
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cumulative[mid]! <= d) lo = mid;
    else hi = mid - 1;
  }
  const i = lo;
  const j = (i + 1) % count;
  const from = cumulative[i]!;
  const span = cumulative[i + 1]! - from;
  const f = span > 0 ? Math.min(1, (d - from) / span) : 0;

  out.x = xz[i * 2]! + (xz[j * 2]! - xz[i * 2]!) * f;
  out.z = xz[i * 2 + 1]! + (xz[j * 2 + 1]! - xz[i * 2 + 1]!) * f;
  const h = heading[i]!;
  out.heading = wrapAngle(h + wrapAngle(heading[j]! - h) * f);
  return out;
}

/** Squared distance from a point to segment `i` (sample `i` to the next); `t` is left in `segT`. */
let segT = 0;
function segmentDistanceSq(x: number, z: number, i: number): number {
  const { count, xz } = TRACK;
  const j = (i + 1) % count;
  const ax = xz[i * 2]!;
  const az = xz[i * 2 + 1]!;
  const dx = xz[j * 2]! - ax;
  const dz = xz[j * 2 + 1]! - az;
  const lengthSq = dx * dx + dz * dz;
  const t = lengthSq > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / lengthSq)) : 0;
  segT = t;
  const px = ax + dx * t - x;
  const pz = az + dz * t - z;
  return px * px + pz * pz;
}

/**
 * The nearest place on the center line to a point: the nearest sample, the distance to the line
 * (measured to the segments either side of that sample, not only to the sample), and how far
 * round the lap that place is. A plain search over all the samples, which allocates nothing.
 * Writes into `out` and returns it.
 */
export function nearestOnTrack<T extends TrackNearest>(x: number, z: number, out: T): T {
  const { count, xz, cumulative } = TRACK;
  let index = 0;
  let best = Infinity;
  for (let i = 0; i < count; i++) {
    const dx = xz[i * 2]! - x;
    const dz = xz[i * 2 + 1]! - z;
    const d = dx * dx + dz * dz;
    if (d < best) {
      best = d;
      index = i;
    }
  }

  const before = (index + count - 1) % count;
  const beforeSq = segmentDistanceSq(x, z, before);
  const beforeT = segT;
  const afterSq = segmentDistanceSq(x, z, index);
  const afterT = segT;
  const segment = beforeSq < afterSq ? before : index;
  const t = beforeSq < afterSq ? beforeT : afterT;
  const along = cumulative[segment]! + (cumulative[segment + 1]! - cumulative[segment]!) * t;

  out.index = index;
  out.distance = Math.sqrt(Math.min(beforeSq, afterSq));
  out.along = along >= trackLength ? along - trackLength : along;
  return out;
}

const lateralAim: TrackPose = { x: 0, z: 0, heading: 0 };

/**
 * Meters right of the center line (negative: left) of a point whose nearest place is `n` (from
 * `nearestOnTrack`). On the main straight, heading π, positive is +X, the apron's side.
 */
export function lateralOf(x: number, z: number, n: { index: number; along: number }): number {
  poseAt(n.along, lateralAim);
  return (
    (x - lateralAim.x) * -Math.cos(lateralAim.heading) +
    (z - lateralAim.z) * Math.sin(lateralAim.heading)
  );
}

const gridSpot = poseAt(-GRID_BACK, { x: 0, z: 0, heading: 0 });

/**
 * Where the car starts: 8 m before the start line, facing straight down the main straight
 * (heading π, toward −Z and the name sign). The track's own tangent there is about 5° off that,
 * because the straight is still easing out of the last corner; square, the chase camera frames
 * the whole sign on a phone and the car runs true down the straight.
 */
export const GRID: Readonly<TrackPose> = Object.freeze({
  x: gridSpot.x,
  z: gridSpot.z,
  heading: Math.PI,
});

let outline: string | null = null;

/**
 * The center line as the `d` of a closed SVG path, for the mini-map and the lap chart: world x
 * across and world z down, in meters, so −Z (the name sign) is at the top as on the map.
 */
export function trackOutline(): string {
  if (outline !== null) return outline;
  const { count, xz } = TRACK;
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    parts.push(`${i === 0 ? 'M' : 'L'}${xz[i * 2]!.toFixed(1)} ${xz[i * 2 + 1]!.toFixed(1)}`);
  }
  outline = `${parts.join('')}Z`;
  return outline;
}
