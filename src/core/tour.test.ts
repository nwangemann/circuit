import { describe, expect, it } from 'vitest';
import type { CarInput } from './car.ts';
import { GRID_POSE, WORLD, surfaceAt } from './layout.ts';
import { advance, createSim } from './sim.ts';
import { TOUR, cardAt, createTour, stepTour, tourInput } from './tour.ts';
import { nearestOnTrack, trackLength } from './track.ts';

describe('the guided lap', () => {
  it('never asks for throttle above the cap speed', () => {
    const tour = createTour();
    const out: CarInput = { throttle: 0, steer: 0 };
    const car = { x: GRID_POSE.x, z: GRID_POSE.z, heading: GRID_POSE.heading, speed: 20, steer: 0 };
    for (let i = 0; i < 20; i++)
      expect(tourInput(tour, car, 1 / 60, out).throttle).toBeLessThanOrEqual(0);
    expect(TOUR.speed).toBeLessThan(car.speed);
  });

  it('drives one lap by itself and stays on the road', () => {
    const sim = createSim(WORLD, surfaceAt, GRID_POSE);
    const tour = createTour();
    const input: CarInput = { throttle: 0, steer: 0 };
    const near = { index: 0, distance: 0, along: 0 };
    tour.lastAlong = nearestOnTrack(sim.state.x, sim.state.z, near).along / trackLength;
    let worst = 0;
    let done = false;
    const step = 1 / 120;
    for (let t = 0; t < 60 && !done; t += step) {
      tourInput(tour, sim.state, step, input);
      advance(sim, input, step);
      nearestOnTrack(sim.state.x, sim.state.z, near);
      worst = Math.max(worst, near.distance);
      done = stepTour(tour, near.along / trackLength);
    }
    expect(done).toBe(true);
    expect(worst).toBeLessThan(5.5);
  });

  it('shows each of the seven cards once round the lap', () => {
    const seen: number[] = [];
    for (let k = 0; k < 7000; k++) {
      const c = cardAt(k / 7000, 7);
      if (c >= 0 && seen[seen.length - 1] !== c) seen.push(c);
    }
    // The last card runs on past the start line, so the lap opens in it.
    expect(seen.slice(seen.indexOf(0))).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});
