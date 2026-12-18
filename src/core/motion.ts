/**
 * Small idle motions, as maths: the wave along the gantry's flags, the pulse of the tower's ring
 * of light and, for the lit look, the flashes in the crowd and
 * the car's breathing rear light. Under reduced motion all hold still.
 */

/** The flags: how far the free end swings (metres), waves a second, and waves along the flag. */
export const FLAG = { swing: 0.25, hertz: 1.4, waves: 0.7 } as const;

/**
 * How far a point of a flag is pushed sideways at time `t` seconds. `u` runs from 0 at the staff,
 * which holds still, to 1 at the free end, which swings the most.
 */
export function flagWave(u: number, t: number, reduced: boolean): number {
  if (reduced) return 0;
  return FLAG.swing * u * Math.sin(2 * Math.PI * (FLAG.waves * u - FLAG.hertz * t));
}

/** The tower's ring: its dimmest level (of 1) and the seconds of one pulse. */
export const RING_PULSE = { low: 0.55, period: 3 } as const;

/** The ring's brightness at time `t`, from `low` to 1 and back; steady at 1 under reduced motion. */
export function ringPulse(t: number, reduced: boolean): number {
  if (reduced) return 1;
  const wave = 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / RING_PULSE.period);
  return RING_PULSE.low + (1 - RING_PULSE.low) * wave;
}

/**
 * The crowd's twinkle, in the lit look: one spectator in `every` holds up a light that flashes
 * for `flash` seconds once every `period`, each at its own moment. `peak` is the flash's
 * brightness (above 1, so it blooms) and `size` its width in metres.
 */
export const TWINKLE = { every: 10, period: 4, flash: 0.16, peak: 3, size: 0.9 } as const;

/**
 * How bright one light is at time `t` seconds, 0 to 1: dark, but for one short rise and fall each
 * period. `phase` (0 to 1) says when in the period its flash comes. Always 0 under reduced motion.
 */
export function flashLevel(t: number, phase: number, reduced: boolean): number {
  if (reduced) return 0;
  const at = (t / TWINKLE.period + phase) % 1;
  const u = (at * TWINKLE.period) / TWINKLE.flash;
  return u < 1 ? Math.sin(Math.PI * u) : 0;
}

/**
 * The car's rear light at rest, in the lit look: it breathes between `low` and `high` (of its
 * full, braking brightness) once every `period` seconds.
 */
export const REAR_BREATH = { low: 0.25, high: 0.55, period: 2.4 } as const;

/** The resting rear light's level at time `t`; steady half way under reduced motion. */
export function rearBreath(t: number, reduced: boolean): number {
  const { low, high, period } = REAR_BREATH;
  if (reduced) return (low + high) / 2;
  return low + (high - low) * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / period));
}
