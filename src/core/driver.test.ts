import { describe, expect, it } from 'vitest';
import { CAR, type CarInput } from './car.ts';
import { aheadFor, followTrack, steerToward } from './driver.ts';
import { GRID_POSE, WORLD, surfaceAt } from './layout.ts';
import { advance, createSim } from './sim.ts';
import { nearestOnTrack, trackLength } from './track.ts';

describe('the test driver', () => {
  it('aims 6 m ahead when slow and further at speed', () => {
    expect(aheadFor(0)).toBe(6);
    expect(aheadFor(10)).toBe(6);
    expect(aheadFor(26)).toBeCloseTo(11.7, 9);
  });

  it('steers right for a point on the right, left for one on the left, and straight for one ahead', () => {
    const state = { x: 0, z: 0, heading: 0, speed: 10, steer: 0 };
    // At heading 0 the car's right is −X.
    expect(steerToward(state, -5, 10)).toBeGreaterThan(0);
    expect(steerToward(state, 5, 10)).toBeLessThan(0);
    expect(steerToward(state, 0, 10)).toBeCloseTo(0, 12);
    expect(steerToward(state, -10, 0)).toBe(1);
    expect(steerToward(state, 10, 0)).toBe(-1);
    // Across the ±π seam it still takes the short way.
    const south = { ...state, heading: Math.PI - 0.05 };
    expect(Math.abs(steerToward(south, -0.5, -10))).toBeLessThan(0.5);
  });
});

/** Drives from the grid at `throttle` until the car has gone a whole lap past the start line. */
function lap(throttle: number) {
  const sim = createSim(WORLD, surfaceAt, GRID_POSE);
  const input: CarInput = { throttle: 0, steer: 0 };
  const near = { index: 0, distance: 0, along: 0 };
  const step = 1 / CAR.stepHz;
  let last = nearestOnTrack(sim.state.x, sim.state.z, near).along;
  let covered = 0;
  let worst = 0;
  let offTarmac = 0;
  let time = 0;
  // The grid is 8 m before the line, so a lap from a standing start covers the lap and that.
  const toCover = trackLength + (trackLength - last);
  while (covered < toCover && time < 120) {
    followTrack(sim.state, throttle, input);
    advance(sim, input, step);
    time += step;
    nearestOnTrack(sim.state.x, sim.state.z, near);
    let moved = near.along - last;
    if (moved < -trackLength / 2) moved += trackLength;
    if (moved > trackLength / 2) moved -= trackLength;
    covered += moved;
    last = near.along;
    worst = Math.max(worst, near.distance);
    if (surfaceAt(sim.state.x, sim.state.z) === 'grass') offTarmac++;
  }
  return { time, worst, offTarmac, topSpeed: sim.state.speed };
}

describe('drivability', () => {
  it('laps the circuit flat out in 22 to 25 s without straying 3.5 m from the centre line', () => {
    const { time, worst, offTarmac } = lap(1);
    expect(time).toBeGreaterThan(22);
    expect(time).toBeLessThan(25);
    expect(worst).toBeLessThan(3.5);
    expect(offTarmac).toBe(0);
  });

  it('holds the line closely at half throttle too', () => {
    const { time, worst } = lap(0.5);
    expect(time).toBeLessThan(120);
    expect(worst).toBeLessThan(3.5);
  });
});
