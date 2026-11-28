import { createLap, type Lap } from '../core/lap.ts';

/**
 * The lap timer's state. One plain mutable object, as `carPose` is: the `Driver` steps it every
 * frame while driving and the lap time's display reads it a few times a second. Not React
 * state, and nothing subscribes to it.
 */
export const lap: Lap = createLap();
