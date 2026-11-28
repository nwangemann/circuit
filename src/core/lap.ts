import { trackLength } from './track.ts';

/**
 * The lap timer (docs/world.md, "Moving"): a lap starts and ends on the start line, driven
 * forward, and counts only if the car went round the circuit. It keeps the time in hand, the
 * lap before and the best of this visit. Nothing is stored. Pure state, stepped once a frame
 * while driving; a step allocates nothing.
 */
export const LAP = {
  /** Further than this from the centre line, the car's place on the lap is not trusted. */
  near: 20,
  /** The lap is this many parts, which must be driven in order. */
  sectors: 4,
} as const;

export interface Lap {
  /** A lap is being timed. */
  running: boolean;
  /** Seconds since the line, in simulation time. */
  current: number;
  /** The lap before, or 0 for none. */
  last: number;
  /** The best lap of this visit, or 0 for none. */
  best: number;
  /** Completed laps. */
  laps: number;
  /** The furthest part of the lap reached, in order, since the line: 0 to `sectors` − 1. */
  sector: number;
  /** Where the car was at the last trusted step, metres round the lap; −1 for unknown. */
  along: number;
}

export function createLap(): Lap {
  return { running: false, current: 0, last: 0, best: 0, laps: 0, sector: 0, along: -1 };
}

/** Drops the lap in hand (a visit to a place, or a return to the garage). The best stays. */
export function cancelLap(lap: Lap): void {
  lap.running = false;
  lap.current = 0;
  lap.sector = 0;
  lap.along = -1;
}

const sectorOf = (along: number) =>
  Math.min(LAP.sectors - 1, Math.floor((along / trackLength) * LAP.sectors));

/**
 * One frame of the timer. `along` and `off` are the car's place on the lap and its distance
 * from the centre line (`sim.nearest`), `speed` its speed along its heading, and `dt` the
 * simulation time this frame.
 *
 * Crossing the line forward ends a lap that has been through every part in order, and starts
 * the next; the time already spent past the line this frame goes to the new lap, so a lap time
 * does not depend on the frame rate. Crossing it backward drops the lap in hand.
 */
export function stepLap(lap: Lap, along: number, off: number, speed: number, dt: number): void {
  if (lap.running) lap.current += dt;
  // Away from the track the nearest point on it jumps about: keep the time, trust nothing else.
  if (off > LAP.near) return;
  const before = lap.along;
  lap.along = along;
  if (before < 0) return;

  const from = sectorOf(before);
  const to = sectorOf(along);
  const last = LAP.sectors - 1;
  if (from === last && to === 0 && speed > 0) {
    // Over the line, forward. `along` metres of this frame were driven after it.
    const after = Math.min(dt, along / Math.max(speed, 1));
    if (lap.running && lap.sector === last) {
      lap.last = lap.current - after;
      lap.best = lap.best > 0 ? Math.min(lap.best, lap.last) : lap.last;
      lap.laps += 1;
    }
    lap.running = true;
    lap.current = after;
    lap.sector = 0;
    return;
  }
  if (from === 0 && to === last) {
    // Back over the line: this lap cannot count.
    lap.running = false;
    lap.current = 0;
    lap.sector = 0;
    return;
  }
  // The next part, in order. Parts are never skipped and never undone.
  if (lap.running && to === lap.sector + 1) lap.sector = to;
}

/** A lap time as `m:ss.hh` (or `m:ss.t` with `tenths`), for example `0:23.41`. */
export function formatLap(seconds: number, tenths = false): string {
  const total = Math.max(0, seconds);
  const unit = tenths ? 10 : 100;
  const ticks = Math.floor(total * unit + 1e-9);
  const minutes = Math.floor(ticks / (60 * unit));
  const rest = ticks - minutes * 60 * unit;
  const secs = Math.floor(rest / unit);
  const part = rest - secs * unit;
  return `${minutes}:${String(secs).padStart(2, '0')}.${String(part).padStart(tenths ? 1 : 2, '0')}`;
}
