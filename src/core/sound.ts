import { TUNNEL } from './layout';
import { WORK_ALONG } from './works';

/** Every number of the circuit's sound. The sound is made in code: no files. */
export const SOUND = {
  master: 0.5,
  engine: { low: 55, high: 220, gain: 0.12, idle: 0.04 },
  filter: { base: 400, perSpeed: 2200, perBoost: 2000 },
  road: { center: 800, gain: 0.08, grass: 0.4 },
  pluck: { seconds: 0.4, gain: 0.25 },
  chord: { attack: 0.2, release: 1.3, gain: 0.12 },
  thump: { from: 80, to: 40, seconds: 0.15, gain: 0.4 },
  /**
   * The jump: at take-off a `whoop`, two triangles gliding up from scale steps `from` to `to`
   * (and the same a fifth higher, `fifth` steps up) over `seconds`; in the air a quiet sine
   * `whistle` that rises an octave with every `octave` meters of height and falls as the car does.
   */
  jump: {
    whoop: { from: 5, to: 10, fifth: 3, seconds: 0.4, attack: 0.03, gain: 0.14 },
    whistle: { octave: 2, gain: 0.04 },
  },
  others: { gain: 0.05, reach: 40 },
  /**
   * The engine's cycle under a steady throttle (ADR 22), so it never drones:
   * - `gear`: the pitch climbs `semitones` through each gear and drops back in the last `fall`
   *   of it, the level dipping by `dip` at the change. The gears' lengths in seconds differ, so
   *   the climb never falls into an even beat. Its depth grows with speed (full from `fullAt`
   *   of top speed), so the idle stays still.
   * - `filter`: the cutoff sweeps ± `octaves` and the resonance moves between `q`, on slow rates.
   * - `sub`: a triangle an octave down whose level breathes between the two ends of `level`.
   * - `chorus`: the second saw's detune ratio swings between `from` and `to`, so the beat between
   *   the saws slows and quickens.
   * Each slow part is the mean of two sines at rates in no simple ratio, so the sum never loops.
   */
  cycle: {
    gear: {
      semitones: 4,
      lengths: [4.4, 3.6, 5.2, 3.9, 4.8, 3.3, 5.6],
      fall: 0.12,
      dip: 0.3,
      fullAt: 0.3,
    },
    filter: { octaves: 0.7, q: [0.8, 4.5], rates: [0.083, 0.031], qRates: [0.057, 0.019] },
    sub: { level: [0.1, 0.9], rates: [0.137, 0.061] },
    chorus: { from: 1.003, to: 1.018, rates: [0.047, 0.017] },
  },
} as const;

/** The boosted top speed, in meters a second. */
export const TOP_SPEED = 34;

/** How near top speed, from 0 to 1. */
export function speedShare(speed: number): number {
  return Math.min(1, Math.max(0, Math.abs(speed) / TOP_SPEED));
}

/** The engine's pitch: two octaves from `low` at rest to `high` at top speed. */
export function enginePitch(speed: number): number {
  return SOUND.engine.low * 2 ** (2 * speedShare(speed));
}

/** The engine filter's cutoff in Hz; `boost` is 0 to 1. */
export function filterFor(speed: number, boost: number): number {
  const f = SOUND.filter;
  return f.base + f.perSpeed * speedShare(speed) + f.perBoost * Math.min(1, Math.max(0, boost));
}

/** Fixed phases, so the cycle's slow parts start apart from one another. */
const PHASE = { filter: 0.4, q: 2.1, sub: 4.0, chorus: 5.3 } as const;

/** A slow wave from −1 to 1 at time `t` seconds: the mean of two sines at unrelated rates. */
function wander(t: number, rates: readonly number[], phase: number): number {
  const a = rates[0] ?? 0;
  const b = rates[1] ?? 0;
  return (Math.sin(2 * Math.PI * a * t + phase) + Math.sin(2 * Math.PI * b * t + 1.7 * phase)) / 2;
}

/** From −1..1 to the range `[lo, hi]`. */
const between = (w: number, [lo, hi]: readonly number[]) =>
  (lo ?? 0) + (((hi ?? 0) - (lo ?? 0)) * (w + 1)) / 2;

/** The seconds of one round of the gears. */
const GEAR_ROUND = SOUND.cycle.gear.lengths.reduce((a, b) => a + b, 0);

/**
 * Where the gear cycle is at time `t`: `rise` from 0 to 1 through a gear and back to 0 at the
 * change, and `change` from 0 to 1 and back over the change itself.
 */
export function gearAt(t: number): { rise: number; change: number } {
  const g = SOUND.cycle.gear;
  let left = ((t % GEAR_ROUND) + GEAR_ROUND) % GEAR_ROUND;
  let length: number = g.lengths[0];
  for (const l of g.lengths) {
    length = l;
    if (left < l) break;
    left -= l;
  }
  const p = Math.min(1, left / length);
  const climb = 1 - g.fall;
  if (p < climb) {
    const x = p / climb;
    // Quick off the change, then steadier: half straight, half eased out.
    return { rise: 0.5 * x + 0.5 * (1 - (1 - x) ** 2), change: 0 };
  }
  const y = (p - climb) / g.fall;
  return { rise: 0.5 * (1 + Math.cos(Math.PI * y)), change: Math.sin(Math.PI * y) };
}

/** The engine's cycle at one moment: multipliers for pitch, level and cutoff, and absolute values. */
export interface EngineCycle {
  /** Multiplies the engine's pitch. */
  pitch: number;
  /** Multiplies the engine's level. */
  level: number;
  /** Multiplies the filter's cutoff. */
  filter: number;
  /** The filter's resonance. */
  q: number;
  /** The sub octave's share of the engine's level, 0 to 1. */
  sub: number;
  /** The second saw's frequency ratio to the first. */
  detune: number;
}

/**
 * How the engine cycles at time `t` seconds and `speed`: the gears climb and change, the tone
 * sweeps, the sub octave breathes and the chorus swings, so a held throttle keeps moving.
 */
export function engineCycle(t: number, speed: number, out: EngineCycle): EngineCycle {
  const c = SOUND.cycle;
  const depth = Math.min(1, speedShare(speed) / c.gear.fullAt);
  const { rise, change } = gearAt(t);
  out.pitch = 2 ** ((c.gear.semitones * depth * rise) / 12);
  out.level = 1 - c.gear.dip * depth * change;
  out.filter = 2 ** (c.filter.octaves * wander(t, c.filter.rates, PHASE.filter));
  out.q = between(wander(t, c.filter.qRates, PHASE.q), c.filter.q);
  out.sub = between(wander(t, c.sub.rates, PHASE.sub), c.sub.level);
  out.detune = between(wander(t, c.chorus.rates, PHASE.chorus), [c.chorus.from, c.chorus.to]);
  return out;
}

/** The whoop's glide, the lower voice or the one a fifth up: start and end in Hz, an octave apart. */
export function whoopHz(fifth: boolean): [number, number] {
  const w = SOUND.jump.whoop;
  const up = fifth ? w.fifth : 0;
  return [noteHz(w.from + up), noteHz(w.to + up)];
}

/** The slide whistle's pitch at height `y` meters: D5 on the ground, an octave higher per `octave` m. */
export function whistleHz(y: number): number {
  return noteHz(SOUND.jump.whoop.to) * 2 ** (Math.max(0, y) / SOUND.jump.whistle.octave);
}

/** The road noise's gain: louder with speed, quieter on grass. */
export function roadGain(speed: number, surface: 'tarmac' | 'grass'): number {
  const grass = surface === 'grass' ? SOUND.road.grass : 1;
  return SOUND.road.gain * speedShare(speed) * grass;
}

/** The scale: D minor pentatonic, in semitones above D. */
export const SCALE = [0, 3, 5, 7, 10] as const;

/** D3 in Hz. */
export const D3 = 146.83;

/** The frequency of scale note `step` counted upward from D3 (step 5 is D4). */
export function noteHz(step: number): number {
  const octave = Math.floor(step / SCALE.length);
  const semitones =
    (SCALE[((step % SCALE.length) + SCALE.length) % SCALE.length] ?? 0) + 12 * octave;
  return D3 * 2 ** (semitones / 12);
}

/** The note of tunnel frame 0 to 25: a rising run of 13 notes, two frames to a note. */
export function tunnelNote(frame: number): number {
  return noteHz(Math.floor(frame / 2));
}

/** Which tunnel frame the car is under (nearest), or −1 outside the tunnel. */
export function tunnelFrameAt(along01: number): number {
  if (along01 < TUNNEL.from || along01 > TUNNEL.to) return -1;
  const last = TUNNEL.frames - 1;
  const at = ((along01 - TUNNEL.from) / (TUNNEL.to - TUNNEL.from)) * last;
  return Math.min(last, Math.max(0, Math.round(at)));
}

/** Where the wall of tires stands, as a share of the lap. */
const WALL_ALONG = 0.9;

/** The places that play a chord as the car passes. */
const CHORD_PLACES: Readonly<Record<string, number>> = { ...WORK_ALONG, wall: WALL_ALONG };

/** Three scale steps for each work's chord. */
export const WORK_CHORDS: Readonly<Record<string, readonly number[]>> = {
  gate: [0, 2, 4],
  tunnel: [1, 3, 5],
  monogram: [2, 4, 6],
  field: [3, 5, 7],
  fins: [0, 3, 5],
  tower: [2, 5, 7],
  wall: [4, 6, 9],
};

/** The chord for a finished lap. */
export const LAP_CHORD: readonly number[] = [5, 7, 9, 10];

/** The key of the work whose place lies between the two positions (forward, wrapping), or null. */
export function workPassed(previousAlong01: number, along01: number): string | null {
  const wrap = along01 < previousAlong01;
  for (const [key, at] of Object.entries(CHORD_PLACES)) {
    const inside = wrap
      ? at > previousAlong01 || at <= along01
      : at > previousAlong01 && at <= along01;
    if (inside) return key;
  }
  return null;
}

/** The gain of another car at `distance` meters: nothing beyond `reach`. */
export function otherGain(distance: number): number {
  return SOUND.others.gain * Math.max(0, 1 - distance / SOUND.others.reach);
}
