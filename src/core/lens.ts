import type { Route } from './route.ts';

/**
 * The lens of the lit look: the tilt-shift blur that makes high views read as a model on a table
 * (`tilt`), and the boost streaks and flare drawn by later passes. `scene/Look.tsx` draws with it.
 * The tilt is light, so lit things stay crisp; the flares are off unless `?lens=flare` asks.
 */
export const LENS = {
  tilt: {
    centre: 0.5,
    band: 0.24,
    soft: 0.26,
    blur: 0.004,
    ease: 0.4,
    taps: { high: 13, medium: 7 },
  },
  streak: { reach: 0.025, taps: 8, clear: 0.2 },
  flare: { reach: 0.12, strength: 0.4, taps: 16 },
} as const;

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Whether the view is a high one that reads as a miniature: the Projects overview (no project
 * open), Contact, and the landing while the show plays in its first 3 s. `showTime` is the
 * show's clock while it plays, and negative when it does not.
 */
export function miniature(space: Route['space'], hasItem: boolean, showTime: number): boolean {
  if (space === 'projects') return !hasItem;
  if (space === 'contact') return true;
  if (space === 'landing') return showTime >= 0 && showTime < 3;
  return false;
}

/** The blur radius (a share of the picture's height) for a pixel at height `v` (0 to 1). */
export function tiltAmount(v: number, strength: number): number {
  const { centre, band, soft, blur } = LENS.tilt;
  return blur * strength * smoothstep(band, band + soft, Math.abs(v - centre));
}
