/**
 * The lines the AI cars drive: one fast line round the lap and two lanes for when two
 * cars meet. Each is a lateral offset from the centre line, in metres right of it (negative:
 * left), the same sense as `lateralOf` in `track.ts`. Pure numbers: no three, no DOM.
 */
import { BOOST, CAR } from './car.ts';
import { JUMP, airTime } from './jump.ts';
import { JUMP_ATS } from './layout.ts';
import { TRACK, TRACK_HALF_WIDTH, trackLength } from './track.ts';
import { TRAITS } from './traits.ts';

export const LINES = {
  /** The fast line keeps this far inside the tarmac's edge, besides the car's own radius. */
  margin: 0.6,
  /** Smoothing passes at each spacing; coarse spacings get more (times the root of the spacing). */
  passes: 100,
  /** The spacings, in samples, the line is smoothed at, coarse to fine. */
  steps: [24, 12, 6, 3, 1],
  /** Metres from the centre line to the middle of each lane. */
  lane: 3.2,
  /** Round each jump the line runs parallel to the road, from `jumpBefore` metres before the
   * ramp's foot (so the car is settled on it at the lip) to `jumpAfter` past where the fastest
   * car lands, so a car in the air (which cannot steer) flies along the road. */
  jumpBefore: 25,
  jumpAfter: 4,
} as const;

/** The stretches round the jumps, `[from, to]` in metres along the lap, where the line is parallel. */
const FLIGHTS: readonly (readonly [number, number])[] = JUMP_ATS.map((at) => {
  const top = CAR.maxSpeed * BOOST.top * (1 + TRAITS.spread);
  const lip = at * trackLength;
  return [lip - JUMP.rise - LINES.jumpBefore, lip + top * airTime(top) + LINES.jumpAfter];
});

/** How far the fast line may go from the centre line, either side. */
export const FAST_LINE_REACH = TRACK_HALF_WIDTH - CAR.radius - LINES.margin;

/**
 * Finds the fast line by evening out its curvature (the method of Rémi Coulom's K1999 driver):
 * each point slides sideways across the road until the line's bend there is the mean of its
 * neighbours' bends, within `FAST_LINE_REACH` of the centre line. Evening the bend out round a
 * corner opens it: the line runs wide on the way in, close to the inside at the apex and wide on
 * the way out. It is first found on points far apart, then refined on closer ones. About 10 ms.
 */
function findFastLine(): Float32Array {
  const { count: n, xz, heading } = TRACK;
  const reach = FAST_LINE_REACH;
  const off = new Float64Array(n);
  const px = new Float64Array(n);
  const pz = new Float64Array(n);
  // The sideways direction at each sample: to the right of travel.
  const nx = new Float64Array(n);
  const nz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    nx[i] = -Math.cos(heading[i]!);
    nz[i] = Math.sin(heading[i]!);
    px[i] = xz[i * 2]!;
    pz[i] = xz[i * 2 + 1]!;
  }
  const place = (i: number) => {
    px[i] = xz[i * 2]! + nx[i]! * off[i]!;
    pz[i] = xz[i * 2 + 1]! + nz[i]! * off[i]!;
  };
  /** The signed bend (one over the radius) of the circle through `p`, the point `x, z` and `q`. */
  const bend = (p: number, x: number, z: number, q: number) => {
    const x1 = px[q]! - x;
    const z1 = pz[q]! - z;
    const x2 = px[p]! - x;
    const z2 = pz[p]! - z;
    const x3 = px[q]! - px[p]!;
    const z3 = pz[q]! - pz[p]!;
    const lengths = Math.sqrt((x1 * x1 + z1 * z1) * (x2 * x2 + z2 * z2) * (x3 * x3 + z3 * z3));
    return lengths > 0 ? (2 * (x1 * z2 - x2 * z1)) / lengths : 0;
  };
  /** Slides point `i` so the circle through `p`, `i` and `q` bends by `target`. */
  const adjust = (p: number, i: number, q: number, target: number) => {
    const cx = xz[i * 2]!;
    const cz = xz[i * 2 + 1]!;
    // Start where the chord from p to q crosses the road at i (no bend), then take one Newton
    // step toward the target bend.
    const dx = px[q]! - px[p]!;
    const dz = pz[q]! - pz[p]!;
    const across = dx * nz[i]! - dz * nx[i]!;
    let o = Math.abs(across) > 1e-9 ? (dz * (cx - px[p]!) - dx * (cz - pz[p]!)) / across : off[i]!;
    o = Math.max(-reach - 1, Math.min(reach + 1, o));
    const h = 1e-3;
    const slope = bend(p, cx + nx[i]! * (o + h), cz + nz[i]! * (o + h), q) / h;
    if (Math.abs(slope) > 1e-9) o += target / slope;
    off[i] = Math.max(-reach, Math.min(reach, o));
    place(i);
  };
  const smooth = (step: number, held: Uint8Array | null) => {
    const m = Math.floor(n / step);
    for (let k = 0; k < m; k++) {
      const i = k * step;
      if (held?.[i]) continue;
      const p = ((k - 1 + m) % m) * step;
      const pp = ((k - 2 + m) % m) * step;
      const q = ((k + 1) % m) * step;
      const qq = ((k + 2) % m) * step;
      const before = bend(pp, px[p]!, pz[p]!, i);
      const after = bend(i, px[q]!, pz[q]!, qq);
      const lp = Math.hypot(px[i]! - px[p]!, pz[i]! - pz[p]!);
      const lq = Math.hypot(px[i]! - px[q]!, pz[i]! - pz[q]!);
      adjust(p, i, q, (lq * before + lp * after) / (lp + lq));
    }
  };
  /** Fills the samples between every `step`-th one by straight interpolation. */
  const fill = (step: number, held: Uint8Array | null) => {
    const m = Math.floor(n / step);
    for (let k = 0; k < m; k++) {
      const a = k * step;
      const b = ((k + 1) % m) * step;
      const span = (k + 1 === m ? n : b) - a;
      for (let j = 1; j < span; j++) {
        if (held?.[a + j]) continue;
        off[a + j] = off[a]! + ((off[b]! - off[a]!) * j) / span;
        place(a + j);
      }
    }
  };
  const find = (held: Uint8Array | null) => {
    for (const step of LINES.steps) {
      const passes = LINES.passes * Math.round(Math.sqrt(step));
      for (let pass = 0; pass < passes; pass++) smooth(step, held);
      if (step > 1) fill(step, held);
    }
  };
  find(null);
  // Round each jump: one offset through the flight (the free line's mean there), held while
  // the line is found again, so it eases onto and off it as evenly as it bends anywhere else.
  // Flights that overlap make one stretch with one offset.
  const { cumulative } = TRACK;
  const held = new Uint8Array(n);
  for (const [start, end] of FLIGHTS)
    for (let i = 0; i < n; i++) {
      let g = cumulative[i]! - start;
      if (g < -trackLength / 2) g += trackLength;
      if (g > trackLength / 2) g -= trackLength;
      if (g >= 0 && g <= end - start) held[i] = 1;
    }
  // Each run of held samples, round the lap from a sample that is not held.
  const first = held.indexOf(0);
  for (let k = 0; k < n;) {
    const i = (first + k) % n;
    if (!held[i]) {
      k++;
      continue;
    }
    let len = 0;
    let sum = 0;
    while (k + len < n && held[(first + k + len) % n]) sum += off[(first + k + len++) % n]!;
    for (let j = 0; j < len; j++) {
      off[(first + k + j) % n] = sum / len;
      place((first + k + j) % n);
    }
    k += len;
  }
  find(held);
  return Float32Array.from(off);
}

let found: Readonly<Float32Array> | null = null;

/**
 * The fast line's offset at each track sample, metres right of the centre line. Worked out the
 * first time it is asked for, not when the scene's code loads: it takes about 20 ms, and no car
 * drives it until some seconds into the visit (`OtherCars` asks while the page is idle).
 */
export function fastLine(): Readonly<Float32Array> {
  found ??= findFastLine();
  return found;
}

/** The fast line's offset from the centre line, metres right of it, at a distance along the lap. */
export function fastLineAt(distanceAlongLap: number): number {
  const { count, cumulative } = TRACK;
  let d = distanceAlongLap % trackLength;
  if (d < 0) d += trackLength;
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cumulative[mid]! <= d) lo = mid;
    else hi = mid - 1;
  }
  const span = cumulative[lo + 1]! - cumulative[lo]!;
  const f = span > 0 ? Math.min(1, (d - cumulative[lo]!) / span) : 0;
  const line = fastLine();
  const a = line[lo]!;
  return a + (line[(lo + 1) % count]! - a) * f;
}
