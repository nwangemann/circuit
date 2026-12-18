import type { Station } from './layout.ts';
import type { Space } from './route.ts';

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
  /**
   * The pulse runs once round the lap; masts and lap boards light as it passes them. Once it is
   * home the circuit it drew goes out over `fade`.
   */
  pulse: { from: 0.6, to: 2.6, fade: 1.6 },
  /** How long a mast or a lap board takes to come up once the pulse reaches it. */
  strike: 0.18,
  /**
   * The name lights cube by cube as the swarm's drones land in it (`core/swarm.ts`): the
   * swarm's drop runs over the same time.
   */
  name: { from: 4.2, to: 5.4 },
  /**
   * The swarm's stages (`core/swarm.ts`). Each drone rises over `rise` as the pulse passes its
   * place (so that stage lasts one `rise` longer than the pulse), the swarm streams to the hill
   * over `form` and hangs there as the monogram until the `drop` into the name begins.
   */
  swarm: { rise: 0.5, form: { from: 2.6, span: 1.2 }, drop: { from: 4.2, span: 1.2 } },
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
   * The volley of sparks (`core/fireworks.ts`): the first shell goes up at `from`, so that it
   * bursts as the lamps go out, and the sparks fall away until `to`, which is after `duration`:
   * the card is in place and takes input while the last sparks fade, and the show's clock runs
   * on to `to` without holding `done` back.
   */
  volley: { from: 5.8, to: 9 },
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
    lookFrom: [5, 0, 5],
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
  /** How bright the pulse is drawn: its head and what it has drawn. 0 hides it. */
  pulseGlow: number;
  /** How much of its brightness the drawn part behind the head keeps: 1 in the opening show. */
  pulseHold: number;
  /** Each lap board, in order round the lap. */
  boards: Float32Array;
  /** The share of the name's letters that are lit, in reading order. */
  name: number;
  /**
   * The swarm's stages, each 0 to 1 over its own window: `lift` (the ribbon rises as the pulse
   * passes), `form` (it streams to the hill) and `drop` (it falls into the name).
   */
  swarm: { lift: number; form: number; drop: number };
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
  /**
   * How far through the volley the show is: 0 before the first shell goes up, 1 once the last spark has
   * faded, over `OVERTURE.volley`. Unlike the rest, it runs on past `duration`, to `volley.to`.
   */
  volley: number;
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
    pulseGlow: 0,
    pulseHold: 1,
    boards: new Float32Array(boards),
    name: 0,
    swarm: { lift: 0, form: 0, drop: 0 },
    bays: new Float32Array(bays),
    ring: 0,
    garage: 0,
    lamps: new Float32Array(lamps),
    card: 0,
    volley: 0,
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
 * Any time at or past `OVERTURE.duration` gives the end (the volley of sparks alone runs on to
 * `OVERTURE.volley.to`), and any time at or past that is how the show is skipped. Allocates
 * nothing.
 */
export function overtureAt(time: number, rest: Station, out: Overture): Overture {
  const t = Math.min(Math.max(time, 0), OVERTURE.duration);
  const { pulse, name, swarm, bays, ring, lamps, card, camera, volley } = OVERTURE;

  out.pulse = ramp(t, pulse.from, pulse.to - pulse.from);
  out.pulseGlow = out.pulse > 0 ? 1 - ramp(t, pulse.to, pulse.fade) : 0;
  out.pulseHold = 1;
  strikes(out.masts, t);
  strikes(out.boards, t);
  out.name = ramp(t, name.from, name.to - name.from);
  out.swarm.lift = ramp(t, pulse.from, pulse.to - pulse.from + swarm.rise);
  out.swarm.form = ramp(t, swarm.form.from, swarm.form.span);
  out.swarm.drop = ramp(t, swarm.drop.from, swarm.drop.span);
  for (let i = 0; i < out.bays.length; i++) {
    out.bays[i] = ramp(t, bays.from + i * bays.gap, bays.rise);
  }
  out.ring = ramp(t, ring.from, ring.rise);
  out.garage = garageLevel(t);
  for (let i = 0; i < out.lamps.length; i++) {
    out.lamps[i] = t >= lamps.out ? lamps.rest : t >= lamps.from + i * lamps.gap ? 1 : 0;
  }
  out.card = ease(ramp(t, card.from, card.rise));
  out.volley = ramp(time, volley.from, volley.to - volley.from);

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

/**
 * The scene's answer to a destination pointed at on the title card (`state/preview.ts`): the
 * place it leads to lights up while it is pointed at. Career flares the garage, which then
 * holds a little bright; Projects runs a ripple along the bays; Contact pulses the tower's
 * ring; Drive sends a short pulse of light round the track's edges, a lap every `lap` seconds.
 * Levels are the resting 1 plus the answer, so above 1 is brighter than lit.
 */
export const PREVIEW = {
  garage: { rise: 0.15, peak: 1.5, settle: 0.6, hold: 1.25 },
  /** A crest runs along the bays, `gap` seconds apart, every `period`; each rises to 1 + `lift`. */
  bays: { gap: 0.1, period: 1.6, width: 0.3, lift: 0.6 },
  /** The ring swells to 1 + `lift` and back every `period`. */
  ring: { period: 1.2, lift: 0.7 },
  /** The pulse's head goes round once a `lap`; the part behind it keeps `hold` of its level. */
  drive: { lap: 2.4, hold: 0.08 },
  /** How fast an answer comes up and goes, 1/s (`stepPreviewStrength`). */
  rise: 10,
  fall: 6,
} as const;

/**
 * The resting scene, everything lit, with the answer to `space` on top at `strength` (0 none,
 * 1 full) after `time` seconds of pointing. `still` (reduced motion) holds each answer steady:
 * the garage at its hold, the bays and the ring at their crest, the whole track drawn. Leaves
 * the camera alone. Allocates nothing.
 */
export function previewAt(
  time: number,
  space: Space | null,
  strength: number,
  still: boolean,
  out: Overture,
): Overture {
  out.masts.fill(1);
  out.boards.fill(1);
  out.bays.fill(1);
  out.lamps.fill(OVERTURE.lamps.rest);
  out.name = 1;
  out.swarm.lift = 1;
  out.swarm.form = 1;
  out.swarm.drop = 1;
  out.ring = 1;
  out.garage = 1;
  out.card = 1;
  // `volley` is left alone: sparks still falling when a destination is pointed at keep falling.
  out.pulse = 1;
  out.pulseGlow = 0;
  out.pulseHold = 1;
  out.done = true;
  const k = clamp01(strength);
  if (k === 0 || space === null) return out;
  const t = Math.max(time, 0);

  if (space === 'career') {
    const { rise, peak, settle, hold } = PREVIEW.garage;
    const up = still ? 1 : ramp(t, 0, rise);
    const level =
      up < 1 ? 1 + (peak - 1) * up : peak + (hold - peak) * ease(still ? 1 : ramp(t, rise, settle));
    out.garage = 1 + (level - 1) * k;
  } else if (space === 'projects') {
    const { gap, period, width, lift } = PREVIEW.bays;
    for (let i = 0; i < out.bays.length; i++) {
      // Where this bay is in its own cycle, 0 at the crest's middle.
      const phase = ((((t - i * gap) % period) + period) % period) - width / 2;
      const crest = still ? 1 : phase < width / 2 ? Math.cos((phase / width) * Math.PI) : 0;
      out.bays[i] = 1 + lift * k * crest;
    }
  } else if (space === 'contact') {
    const { period, lift } = PREVIEW.ring;
    const swell = still ? 1 : 0.5 - 0.5 * Math.cos((t / period) * Math.PI * 2);
    out.ring = 1 + lift * k * swell;
  } else {
    out.pulse = still ? 1 : (t / PREVIEW.drive.lap) % 1;
    out.pulseGlow = k;
    out.pulseHold = still ? 1 : PREVIEW.drive.hold;
  }
  return out;
}

/** Moves an answer's strength one frame toward 1 while it is pointed at, toward 0 after. */
export function stepPreviewStrength(strength: number, on: boolean, dt: number): number {
  const next = on ? strength + PREVIEW.rise * dt : strength - PREVIEW.fall * dt;
  return clamp01(next);
}
