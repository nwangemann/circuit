import { describe, expect, it } from 'vitest';
import type { CarInput } from './car.ts';
import { followTrack } from './driver.ts';
import { GRID_POSE, WORLD, surfaceAt } from './layout.ts';
import { LAP, cancelLap, createLap, formatLap, stepLap } from './lap.ts';
import { advance, createSim } from './sim.ts';
import { trackLength } from './track.ts';

const STEP = 1 / 60;

/** Drives the test driver from the grid for `seconds`, stepping a lap timer as the scene does. */
function drive(seconds: number, each?: (time: number, laps: number) => void) {
  const sim = createSim(WORLD, surfaceAt, GRID_POSE);
  const input: CarInput = { throttle: 0, steer: 0 };
  const lap = createLap();
  for (let time = 0; time < seconds; time += STEP) {
    followTrack(sim.state, 1, input);
    advance(sim, input, STEP);
    stepLap(lap, sim.nearest.along, sim.nearest.distance, sim.state.speed, STEP);
    each?.(time, lap.laps);
  }
  return lap;
}

/** The first flying lap's time with the timer stepped `hz` times a second. */
function lapAt(hz: number): number {
  const sim = createSim(WORLD, surfaceAt, GRID_POSE);
  const input: CarInput = { throttle: 0, steer: 0 };
  const lap = createLap();
  // The driver steers at 120 Hz either way; only the timer's frame differs.
  const per = 120 / hz;
  for (let i = 0; i < 60 * 120 && lap.laps < 1; i++) {
    followTrack(sim.state, 1, input);
    advance(sim, input, 1 / 120);
    if (i % per === per - 1) {
      stepLap(lap, sim.nearest.along, sim.nearest.distance, sim.state.speed, per / 120);
    }
  }
  return lap.last;
}

describe('the lap timer', () => {
  it('times flying laps from line to line, and keeps the best', () => {
    const done: number[] = [];
    let laps = 0;
    const lap = drive(75, (time, count) => {
      if (count > laps) {
        laps = count;
        done.push(time);
      }
    });
    // The grid is just before the line: the first crossing starts the clock, and the laps after
    // it are flying laps.
    expect(lap.laps).toBeGreaterThanOrEqual(2);
    expect(lap.last).toBeGreaterThan(19);
    expect(lap.last).toBeLessThan(24);
    expect(lap.best).toBeLessThanOrEqual(lap.last);
    expect(lap.best).toBeGreaterThan(19);
    // A lap's time is the wall time between two crossings, to within a frame.
    expect(done[1]! - done[0]!).toBeGreaterThan(19);
    expect(Math.abs(done[1]! - done[0]! - lap.last)).toBeLessThan(2 * STEP + 0.03);
    expect(lap.running).toBe(true);
  });

  it('gives the same lap time at 30 frames a second as at 120', () => {
    expect(lapAt(30)).toBeGreaterThan(19);
    expect(Math.abs(lapAt(30) - lapAt(120))).toBeLessThan(0.02);
  });

  it('does not count a lap that cuts across the infield', () => {
    const lap = createLap();
    const at = (along: number) => stepLap(lap, along, 0, 20, 0.1);
    // Over the line, a little way round, then straight to the last part and over the line again.
    at(trackLength - 5);
    at(5);
    expect(lap.running).toBe(true);
    at(60);
    at(trackLength - 40);
    at(trackLength - 5);
    at(4);
    expect(lap.laps).toBe(0);
    expect(lap.best).toBe(0);
    // The clock started again at the line.
    expect(lap.running).toBe(true);
    expect(lap.current).toBeLessThan(0.3);
  });

  it('ignores where the car is while it is far from the track', () => {
    const lap = createLap();
    stepLap(lap, trackLength - 5, 0, 20, 0.1);
    stepLap(lap, 5, 0, 20, 0.1);
    for (const along of [100, 250, 400, 520]) stepLap(lap, along, LAP.near + 1, 20, 1);
    // Four seconds passed, but no part of the lap was credited.
    expect(lap.current).toBeGreaterThan(4);
    expect(lap.sector).toBe(0);
    stepLap(lap, 3, 0, 20, 0.1);
    expect(lap.laps).toBe(0);
  });

  it('drops the lap when the car reverses over the line, and counts none on the way back', () => {
    const lap = createLap();
    stepLap(lap, trackLength - 5, 0, 20, 0.1);
    stepLap(lap, 5, 0, 20, 0.1);
    expect(lap.running).toBe(true);
    stepLap(lap, trackLength - 3, 0, -5, 0.1);
    expect(lap.running).toBe(false);
    stepLap(lap, 4, 0, 10, 0.1);
    expect(lap.running).toBe(true);
    expect(lap.laps).toBe(0);
  });

  it('keeps the best when a lap is cancelled by a visit or a return to the garage', () => {
    const lap = drive(55);
    const { best, laps } = lap;
    expect(laps).toBeGreaterThanOrEqual(1);
    cancelLap(lap);
    expect(lap.running).toBe(false);
    expect(lap.current).toBe(0);
    expect(lap.best).toBe(best);
    expect(lap.laps).toBe(laps);
  });

  it('changes its state in place and returns nothing', () => {
    const lap = createLap();
    expect(stepLap(lap, 10, 0, 20, 0.1)).toBeUndefined();
    expect(Object.keys(lap)).toEqual(Object.keys(createLap()));
  });
});

describe('formatLap', () => {
  it('writes minutes, seconds and hundredths', () => {
    expect(formatLap(23.414)).toBe('0:23.41');
    expect(formatLap(0)).toBe('0:00.00');
    expect(formatLap(83.5)).toBe('1:23.50');
    expect(formatLap(59.999)).toBe('0:59.99');
    expect(formatLap(-1)).toBe('0:00.00');
  });

  it('writes tenths for the running time', () => {
    expect(formatLap(12.34, true)).toBe('0:12.3');
    expect(formatLap(61.05, true)).toBe('1:01.0');
  });
});
