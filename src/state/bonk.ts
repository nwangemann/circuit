import { createBonk } from '../core/bonk.ts';

/**
 * Each car's cartoon reaction to a touch (`core/bonk.ts`). `BonkStars` starts and steps both
 * from the visitor's `sim.bump`; each `Car` reads its own to wobble. Not React state.
 */
export const visitorBonk = createBonk();
export const otherBonk = createBonk();
