import { TUNNEL } from './layout';
import { WORK_ALONG } from './works';

/** Every number of the circuit's sound. The sound is made in code: no files. */
export const SOUND = {
  master: 0.5,
  engine: { low: 55, high: 220, gain: 0.12, idle: 0.04, detune: 1.01 },
  filter: { base: 400, perSpeed: 2200, perBoost: 2000 },
  road: { centre: 800, gain: 0.08, grass: 0.4 },
  pluck: { seconds: 0.4, gain: 0.25 },
  chord: { attack: 0.2, release: 1.3, gain: 0.12 },
  thump: { from: 80, to: 40, seconds: 0.15, gain: 0.4 },
  others: { gain: 0.05, reach: 40 },
  /**
   * The engine's slow drift under a steady throttle: how far each part wanders (pitch in cents,
   * filter and level as a share, the second saw's detune as a ratio) and, for each, two slow
   * rates in Hz chosen so that no two are in a simple ratio, so the sum never settles into a loop.
   */
  drift: {
    cents: 6,
    filter: 0.12,
    level: 0.08,
    detune: 0.003,
    rates: {
      pitch: [0.071, 0.193],
      filter: [0.043, 0.117],
      level: [0.089, 0.251],
      detune: [0.037, 0.149],
    },
  },
} as const;

/** The boosted top speed, in metres a second. */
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

/** Fixed phases, so the drift's parts start apart from one another. */
const DRIFT_PHASE = { pitch: 0.4, filter: 2.1, level: 4.0, detune: 5.3 } as const;

/** A slow wave from −1 to 1 at time `t` seconds: the mean of two sines at unrelated rates. */
function wander(t: number, rates: readonly [number, number], phase: number): number {
  const [a, b] = rates;
  return (Math.sin(2 * Math.PI * a * t + phase) + Math.sin(2 * Math.PI * b * t + 1.7 * phase)) / 2;
}

/** The engine's drift at time `t` seconds: multipliers near 1 for its pitch, filter, level and detune. */
export interface EngineDrift {
  pitch: number;
  filter: number;
  level: number;
  detune: number;
}

/** How the engine wanders at time `t`, so a held note keeps changing; never fast or harsh. */
export function engineDrift(t: number, out: EngineDrift): EngineDrift {
  const d = SOUND.drift;
  out.pitch = 2 ** ((d.cents * wander(t, d.rates.pitch, DRIFT_PHASE.pitch)) / 1200);
  out.filter = 1 + d.filter * wander(t, d.rates.filter, DRIFT_PHASE.filter);
  out.level = 1 + d.level * wander(t, d.rates.level, DRIFT_PHASE.level);
  out.detune = 1 + d.detune * wander(t, d.rates.detune, DRIFT_PHASE.detune);
  return out;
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

/** Where the wall of tyres stands, as a share of the lap. */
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

/** The gain of another car at `distance` metres: nothing beyond `reach`. */
export function otherGain(distance: number): number {
  return SOUND.others.gain * Math.max(0, 1 - distance / SOUND.others.reach);
}
