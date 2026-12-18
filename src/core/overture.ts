import type { Station } from './layout.ts';

/**
 * The lights-on show that opens the landing, as one pure function of time: at any moment, which
 * floodlights are on, how far the pulse of light has run round the track, how much of the name
 * is lit, which start lamps burn, and where the camera is on its way down to the resting view.
 * The scene reads the values and draws them; nothing here remembers the last call, so the show
 * can be skipped to any moment, and is the same on every machine.
 *
 * Times are seconds from the start of the show. Levels are 0 (dark) to 1 (lit).
 */
export const OVERTURE = {
  /** The whole show. At and after this, everything rests. */
  duration: 7,
  /** The pulse runs once round the lap; masts and lap boards light as it passes them. */
  pulse: { from: 0.6, to: 2.6 },
  /** How long a mast or a lap board takes to come up once the pulse reaches it. */
  strike: 0.18,
  /** The name lights letter by letter. */
  name: { from: 2.6, to: 4.2 },
  /** The paddock's bays come on one after another, `gap` apart, each over `rise`. */
  bays: { from: 2.8, gap: 0.12, rise: 0.2 },
  /** The tower's ring. */
  ring: { from: 3.4, rise: 0.4 },
  /** The garage flares: up to `peak` in `rise`, then down to 1 over `settle`. */
  garage: { from: 4.4, rise: 0.12, peak: 1.6, settle: 0.7 },
  /** The gantry's lamps light one by one, `gap` apart, and go to `rest` together at `out`. */
  lamps: { from: 4.5, gap: 0.22, out: 6.2, rest: 0 },
  /** The title card rises. */
  card: { from: 6.2, rise: 0.7 },
  /**
   * The camera: it holds at `from`, looking at `lookFrom`, until `start`, then comes down one
   * curve and stops at the resting view at `settle`. `swing` bends the curve round the south of
   * the circuit; the last stretch comes in from `back` metres behind the resting view and `up`
   * metres above it, so the camera arrives low along the straight.
   */
  camera: {
    start: 0.6,
    settle: 6.2,
    from: [-95, 110, 92],
    lookFrom: [10, 0, -25],
    swing: [20, 80, 96],
    back: 45,
    up: 9,
  },
} as const;

type Triple = [x: number, y: number, z: number];

/** The show at one moment. Made once by `createOverture` and filled in by `overtureAt`. */
export interface Overture {
  /** Each floodlight mast, in order round the lap. */
  masts: Float32Array;
  /** How far round the lap the pulse's head is, 0 to 1. The track's edges are lit behind it. */
  pulse: number;
  /** Each lap board, in order round the lap. */
  boards: Float32Array;
  /** The share of the name's letters that are lit, in reading order. */
  name: number;
  /** Each paddock bay. */
  bays: Float32Array;
  /** The tower's ring. */
  ring: number;
  /** The garage's lights. Above 1 for a moment as it flares. */
  garage: number;
  /** Each of the gantry's start lamps, left to right. */
  lamps: Float32Array;
  /** The title card: 0 hidden, 1 in place. */
  card: number;
  /** Where the camera is… */
  position: Triple;
  /** …and what it looks at. */
  target: Triple;
  /** Whether the show is over. */
  done: boolean;
}

export function createOverture(masts: number, boards: number, bays: number, lamps = 7): Overture {
  return {
    masts: new Float32Array(masts),
    pulse: 0,
    boards: new Float32Array(boards),
    name: 0,
    bays: new Float32Array(bays),
    ring: 0,
    garage: 0,
    lamps: new Float32Array(lamps),
    card: 0,
    position: [0, 0, 0],
    target: [0, 0, 0],
    done: false,
  };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** 0 before `from`, 1 after `from + over`, a straight line between. */
const ramp = (t: number, from: number, over: number) => clamp01((t - from) / over);

/** Slow away, slow to a stop (smootherstep). */
const ease = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);

/** When the pulse reaches item `i` of `count` spaced evenly round the lap, each at its middle. */
export function pulseReaches(i: number, count: number): number {
  const { from, to } = OVERTURE.pulse;
  return from + ((i + 0.5) / count) * (to - from);
}

function strikes(levels: Float32Array, t: number): void {
  for (let i = 0; i < levels.length; i++) {
    levels[i] = ramp(t, pulseReaches(i, levels.length), OVERTURE.strike);
  }
}

function garageLevel(t: number): number {
  const { from, rise, peak, settle } = OVERTURE.garage;
  const up = ramp(t, from, rise);
  if (up < 1) return up * peak;
  return peak + (1 - peak) * ease(ramp(t, from + rise, settle));
}

/** One coordinate of the cubic curve through four control values. */
function curve(a: number, b: number, c: number, d: number, u: number): number {
  const v = 1 - u;
  return v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d;
}

/**
 * The show at `time` seconds, written into `out`. `rest` is the resting view the camera ends at.
 * Any time at or past `OVERTURE.duration` gives the end, which is how the show is skipped.
 * Allocates nothing.
 */
export function overtureAt(time: number, rest: Station, out: Overture): Overture {
  const t = Math.min(Math.max(time, 0), OVERTURE.duration);
  const { pulse, name, bays, ring, lamps, card, camera } = OVERTURE;

  out.pulse = ramp(t, pulse.from, pulse.to - pulse.from);
  strikes(out.masts, t);
  strikes(out.boards, t);
  out.name = ramp(t, name.from, name.to - name.from);
  for (let i = 0; i < out.bays.length; i++) {
    out.bays[i] = ramp(t, bays.from + i * bays.gap, bays.rise);
  }
  out.ring = ramp(t, ring.from, ring.rise);
  out.garage = garageLevel(t);
  for (let i = 0; i < out.lamps.length; i++) {
    out.lamps[i] = t >= lamps.out ? lamps.rest : t >= lamps.from + i * lamps.gap ? 1 : 0;
  }
  out.card = ease(ramp(t, card.from, card.rise));

  // The camera: one cubic curve from the high start to the resting view. The third control
  // point is behind and above the resting view, on the line it looks along, so the curve ends
  // travelling the way the view looks.
  const u = ease(ramp(t, camera.start, camera.settle - camera.start));
  const [px, py, pz] = rest.position;
  const [tx, ty, tz] = rest.target;
  const dx = px - tx;
  const dz = pz - tz;
  const flat = Math.hypot(dx, dz) || 1;
  out.position[0] = curve(camera.from[0], camera.swing[0], px + (dx / flat) * camera.back, px, u);
  out.position[1] = curve(camera.from[1], camera.swing[1], py + camera.up, py, u);
  out.position[2] = curve(camera.from[2], camera.swing[2], pz + (dz / flat) * camera.back, pz, u);
  out.target[0] = camera.lookFrom[0] + (tx - camera.lookFrom[0]) * u;
  out.target[1] = camera.lookFrom[1] + (ty - camera.lookFrom[1]) * u;
  out.target[2] = camera.lookFrom[2] + (tz - camera.lookFrom[2]) * u;

  out.done = time >= OVERTURE.duration;
  return out;
}
