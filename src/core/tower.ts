/**
 * The control tower's parts, as numbers (docs/world.md, "The control tower"). Built in its own
 * frame: the origin on the ground at `TOWER`, `y` up. The board stands east of it (+X), facing
 * east, where the contact station looks from.
 */
export const TOWER_PARTS = {
  base: { radius: 3, height: 0.6 },
  shaft: { radius: 1.6, height: 9, sides: 8 },
  cabin: { top: 3.2, bottom: 2.6, height: 2.4, y: 10.4, sides: 8 },
  /** The glazing: a band round the cabin, a little larger than it. */
  glass: { top: 3.26, bottom: 2.86, height: 1.2, y: 10.6, opacity: 0.85 },
  roof: { radius: 3.5, height: 0.8 },
  ring: { radius: 2.7, tube: 0.08, y: 9.1 },
  aerial: { radius: 0.06, height: 3.5 },
  lamp: { radius: 0.14, halo: 1 },
  board: { width: 3, height: 0.8, depth: 0.1, y: 1.6, east: 4.5, post: 0.1 },
} as const;

/** The top of the cabin's roof, where the aerial stands. */
export const TOWER_ROOF_Y =
  TOWER_PARTS.cabin.y + TOWER_PARTS.cabin.height / 2 + TOWER_PARTS.roof.height;

/** The aerial's lamp: on for `on` seconds in every `period`. */
export const AERIAL_BLINK = { on: 0.4, period: 2 } as const;

/** Whether the aerial's lamp is lit at time `t` seconds. Under reduced motion it stays on. */
export function aerialLit(t: number, reduced: boolean): boolean {
  if (reduced) return true;
  const phase = ((t % AERIAL_BLINK.period) + AERIAL_BLINK.period) % AERIAL_BLINK.period;
  return phase < AERIAL_BLINK.on;
}
