import { createBonk } from '../core/bonk.ts';
import { OTHERS_MAX } from './otherCars.ts';

/**
 * Each car's cartoon reaction to a touch (`core/bonk.ts`). `BonkStars` starts and steps them
 * from the visitor's `sim.bump` (and `sim.bumped`, which AI car it was); each `Car` reads its own
 * to wobble. Not React state.
 */
export const visitorBonk = createBonk();
export const otherBonks = Array.from({ length: OTHERS_MAX }, () => createBonk());
