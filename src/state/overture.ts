import { BAY_COUNT } from '../core/layout.ts';
import { OVERTURE, createOverture } from '../core/overture.ts';
import { MASTS } from '../core/scatter.ts';
import { LAP_ORDER } from './known.ts';

/**
 * The opening show's values this frame (`core/overture.ts`), for the scene to read: one object,
 * written by `Overture` before anything that draws from it. `clock.playing` is true only while
 * the show runs; the rest of the time the values are the show's end, with everything lit.
 */
export const show = createOverture(MASTS.count, LAP_ORDER.length, BAY_COUNT);

export const clock = { time: OVERTURE.duration as number, playing: false };
