import { arrivalDelay } from '../core/layout.ts';
import type { Route } from '../core/route.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { lastCrossing } from '../state/route.ts';

/**
 * Seconds the title card or a place's panel, mounting now for `space`, waits before it shows, so
 * it arrives as the camera's move lands (`arrivalDelay`); `null` to show at once (no move under
 * way toward this space, or reduced motion, which cuts instead of moving the camera).
 */
export function waitToArrive(space: Route['space']): number | null {
  const crossing = lastCrossing();
  if (!crossing || crossing.to !== space || prefersReducedMotion()) return null;
  return arrivalDelay(crossing.from, crossing.to, (performance.now() - crossing.at) / 1000);
}
