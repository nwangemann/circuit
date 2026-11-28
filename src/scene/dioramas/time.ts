import type { RootState } from '@react-three/fiber';
import { prefersReducedMotion } from '../../state/motion.ts';

/** The time a model animates by: the scene's clock, or a fixed moment under reduced motion. */
export function modelTime(state: RootState): number {
  return prefersReducedMotion() ? 0 : state.clock.elapsedTime;
}
