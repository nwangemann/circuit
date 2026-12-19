import type { CarInput, CarState } from './car.ts';
import { createPace, stepPace, type Pace } from './pace.ts';
import { trackLength } from './track.ts';

/** The guided lap: the car's cap speed (m/s), how long a card shows (s), and the laps it drives. */
export const TOUR = { speed: 16, cardSeconds: 4, laps: 1 } as const;

export interface Tour {
  on: boolean;
  /** Where the lap began, as a share of the lap. */
  startAlong: number;
  /** Forward distance covered, in laps. */
  travelled: number;
  lastAlong: number;
  pace: Pace;
}

export const createTour = (): Tour => ({
  on: false,
  startAlong: 0,
  travelled: 0,
  lastAlong: 0,
  pace: createPace(),
});

/** The pace rule alone on the road, held to the tour's speed: no throttle above it. */
export function tourInput(
  tour: Tour,
  car: Readonly<CarState>,
  dt: number,
  out: CarInput,
): CarInput {
  stepPace(tour.pace, car, [], dt, out);
  if (car.speed > TOUR.speed) out.throttle = Math.min(out.throttle, 0);
  return out;
}

/** Adds the forward distance since the last call; true once the lap is done. */
export function stepTour(tour: Tour, along01: number): boolean {
  let d = along01 - tour.lastAlong;
  if (d < -0.5) d += 1;
  if (d > 0.5) d -= 1;
  if (d > 0) tour.travelled += d;
  tour.lastAlong = along01;
  return tour.travelled >= TOUR.laps;
}

/** The index of the lap marker just passed, whose card is showing, or −1. */
export function cardAt(along01: number, count: number): number {
  const span = (TOUR.cardSeconds * TOUR.speed) / trackLength;
  let best = -1;
  let bestD = span;
  for (let i = 0; i < count; i++) {
    let d = along01 - (i + 0.5) / count;
    if (d < 0) d += 1;
    // The latest marker passed wins where cards would overlap.
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}
