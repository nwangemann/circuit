/**
 * Small idle motions, as maths: the wave along the gantry's flags and the pulse of the tower's
 * ring of light. Under reduced motion both hold still.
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
