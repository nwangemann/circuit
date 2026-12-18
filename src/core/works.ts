import { YEAR_MARKS } from './layout.ts';

/**
 * How awake the works round the lap are (docs/world.md, "Around the lap"). They start dim and
 * come up with what the visitor has done: a lap driven, and each role opened. A lap's end sends
 * a pulse of extra light round the works in the order of the lap. Nothing is stored between
 * visits. Pure functions of numbers, so the scene only multiplies its light by what they say.
 */
export const WORKS = {
  /** The level before anything is done, the share a lap adds, and the share all the roles add. */
  base: 0.45,
  lap: 0.25,
  roles: 0.3,
  /** The roles that count. */
  roleCount: 7,
  pulse: {
    /** Extra light at the top of the pulse, as a share of the work's own colour. */
    gain: 0.5,
    /** Seconds the pulse lasts at a work, and the time it takes to come up and to go down. */
    hold: 0.5,
    ease: 0.15,
    /** Seconds the pulse takes to run once round the lap, from the line. */
    spread: 2.5,
    /** Under reduced motion every work at once: seconds in all, and the easing at each end. */
    stillHold: 1,
    stillEase: 0.3,
    /** The pulse is over everywhere by this many seconds after the lap. */
    end: 3.2,
  },
} as const;

/** Where each work is along the lap, as a share of it (the year marks' are `YEAR_MARKS.from`). */
export const WORK_ALONG = {
  gate: 0.98,
  tunnel: 0.26,
  monogram: 0.34,
  field: 0.42,
  fins: 0.52,
  tower: 0.59,
} as const;

/** The level of a work with `laps` laps driven and `rolesOpened` of the seven roles opened. */
export function workLevel(laps: number, rolesOpened: number): number {
  const done = Math.min(1, Math.max(0, laps));
  const roles = Math.min(WORKS.roleCount, Math.max(0, rolesOpened));
  return WORKS.base + WORKS.lap * done + (WORKS.roles * roles) / WORKS.roleCount;
}

/** A year mark or a tower slab: full once its role has been opened, otherwise the work level. */
export function roleLevel(opened: boolean, work: number): number {
  return opened ? 1 : work;
}

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/**
 * The extra light (0 to `WORKS.pulse.gain`) at a work `along` the lap (0 to 1), `seconds` after
 * a lap was completed. The pulse reaches a work `along` × `spread` seconds in, stays for `hold`
 * seconds and is eased in and out over `ease`. Under `reduced` every work gets it at once,
 * eased over `stillEase` and for `stillHold` seconds in all.
 */
export function pulseAt(seconds: number, along: number, reduced: boolean): number {
  const { gain, hold, ease, spread, stillHold, stillEase } = WORKS.pulse;
  const length = reduced ? stillHold : hold;
  const edge = reduced ? stillEase : ease;
  const t = seconds - (reduced ? 0 : along * spread);
  if (t <= 0 || t >= length) return 0;
  return gain * Math.min(smooth(t / edge), smooth((length - t) / edge));
}

/** Where each year mark is along the lap, as a share of it. */
export const MARK_ALONG: readonly number[] = YEAR_MARKS.from;
