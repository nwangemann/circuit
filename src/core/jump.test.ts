import { describe, expect, it } from 'vitest';
import { CAR, type CarInput } from './car.ts';
import { followTrack } from './driver.ts';
import {
  JUMP,
  airTime,
  createJump,
  fromLip,
  rampHeight,
  resetJump,
  squashAt,
  stepJump,
  type Ramp,
} from './jump.ts';
import { BOOST_STRIPS, GRID_POSE, JUMP_RAMPS, WORLD, surfaceAt } from './layout.ts';
import { advance, createSim, heightForRender, placeSim } from './sim.ts';
import { poseAt, trackLength } from './track.ts';

const RAMP: Ramp = { lip: 100, halfWidth: 5, lapLength: 400 };
const STEP = 1 / 120;

/** Runs a car straight along the lap at `speed` from 10 m before the lip for `seconds`. */
function run(speed: number, seconds: number, each?: (along: number, time: number) => void) {
  const jump = createJump();
  let along = RAMP.lip - 10;
  let air = 0;
  let apex = 0;
  for (let time = 0; time < seconds; time += STEP) {
    const before = along;
    along += speed * STEP;
    stepJump(jump, RAMP, before, along, 0, speed, STEP);
    if (jump.airborne) air += STEP;
    apex = Math.max(apex, jump.y);
    each?.(along, time);
  }
  return { jump, air, apex };
}

describe('the ramp', () => {
  it('rises to the lip, falls behind it and is flat everywhere else', () => {
    expect(rampHeight(RAMP.lip - JUMP.rise - 1, 0, RAMP)).toBe(0);
    expect(rampHeight(RAMP.lip - JUMP.rise / 2, 0, RAMP)).toBeCloseTo(JUMP.height / 2);
    expect(rampHeight(RAMP.lip, 0, RAMP)).toBeCloseTo(JUMP.height);
    expect(rampHeight(RAMP.lip + JUMP.fall / 2, 0, RAMP)).toBeCloseTo(JUMP.height / 2);
    expect(rampHeight(RAMP.lip + JUMP.fall + 0.1, 0, RAMP)).toBe(0);
    expect(rampHeight(RAMP.lip, RAMP.halfWidth + 0.1, RAMP)).toBe(0);
  });

  it('measures from the lip the short way round the lap', () => {
    const atStart: Ramp = { lip: 2, halfWidth: 5, lapLength: 400 };
    expect(fromLip(399, atStart)).toBeCloseTo(-3);
    expect(fromLip(5, atStart)).toBeCloseTo(3);
  });
});

describe('the jump', () => {
  it('lets a slow car roll up the ramp and down its back without leaving it', () => {
    const { jump, air, apex } = run(JUMP.minSpeed - 1, 2);
    expect(air).toBe(0);
    expect(apex).toBeCloseTo(JUMP.height, 1);
    expect(apex).toBeLessThanOrEqual(JUMP.height);
    expect(jump.y).toBe(0);
    expect(jump.impact).toBe(0);
  });

  it('shows a slow car climbing the slope', () => {
    const jump = createJump();
    stepJump(jump, RAMP, RAMP.lip - 2.1, RAMP.lip - 2, 0, 12, STEP);
    stepJump(jump, RAMP, RAMP.lip - 2, RAMP.lip - 1.9, 0, 12, STEP);
    expect(jump.climb).toBeCloseTo(JUMP.height / JUMP.rise, 2);
  });

  it('throws a car at top speed for about 0.7 s, on an arc that lands once', () => {
    const { jump, air, apex } = run(CAR.maxSpeed, 2);
    expect(air).toBeGreaterThan(0.6);
    expect(air).toBeLessThan(0.8);
    expect(air).toBeCloseTo(airTime(CAR.maxSpeed), 1);
    expect(apex).toBeGreaterThan(1);
    expect(apex).toBeLessThan(1.6);
    expect(jump.airborne).toBe(false);
    expect(jump.y).toBe(0);
    expect(jump.impact).toBeGreaterThan(4);
  });

  it('never drops in a step: the height leaves the lip and returns without a jolt', () => {
    let last = 0;
    let worst = 0;
    const jump = createJump();
    let along = RAMP.lip - 10;
    for (let i = 0; i < 240; i++) {
      const before = along;
      along += CAR.maxSpeed * STEP;
      stepJump(jump, RAMP, before, along, 0, CAR.maxSpeed, STEP);
      worst = Math.max(worst, Math.abs(jump.y - last));
      last = jump.y;
    }
    // The steepest the car moves in a step is the landing's own speed.
    expect(worst).toBeLessThan(0.08);
  });

  it('flies higher and longer the faster the car is', () => {
    const slow = run(JUMP.minSpeed, 2);
    const fast = run(CAR.maxSpeed, 2);
    expect(slow.air).toBeGreaterThan(0.2);
    expect(fast.air).toBeGreaterThan(slow.air);
    expect(fast.apex).toBeGreaterThan(slow.apex);
    expect(airTime(JUMP.minSpeed - 0.1)).toBe(0);
  });

  it('does not throw a car that reverses over the lip or passes beside the ramp', () => {
    const back = createJump();
    stepJump(back, RAMP, RAMP.lip + 0.1, RAMP.lip - 0.1, 0, -CAR.reverseSpeed, STEP);
    expect(back.airborne).toBe(false);
    const beside = createJump();
    stepJump(beside, RAMP, RAMP.lip - 0.1, RAMP.lip + 0.1, RAMP.halfWidth + 1, CAR.maxSpeed, STEP);
    expect(beside.airborne).toBe(false);
    expect(beside.y).toBe(0);
  });

  it('resets to flat ground', () => {
    const { jump } = run(CAR.maxSpeed, 0.5);
    expect(jump.airborne).toBe(true);
    resetJump(jump);
    expect(jump).toEqual(createJump());
  });

  it('squashes the body after a landing and lets it go within a second', () => {
    expect(squashAt(0, 6)).toBe(0);
    const dip = Math.max(...[0.02, 0.04, 0.06, 0.08].map((t) => squashAt(t, 6)));
    expect(dip).toBeGreaterThan(0.05);
    expect(dip).toBeLessThanOrEqual(JUMP.squashMax);
    expect(squashAt(0.05, 100)).toBeLessThanOrEqual(JUMP.squashMax);
    expect(Math.abs(squashAt(0.6, 6))).toBeLessThan(0.002);
    expect(squashAt(1.5, 6)).toBe(0);
    expect(squashAt(0.05, 0)).toBe(0);
  });
});

/** Drives the test driver for `seconds` from the grid, with the ramp in. */
function lapWithRamp(seconds: number, jumpOn: boolean) {
  const sim = createSim(WORLD, surfaceAt, GRID_POSE, JUMP_RAMPS, BOOST_STRIPS);
  sim.jumpOn = jumpOn;
  const input: CarInput = { throttle: 0, steer: 0 };
  let air = 0;
  let worst = 0;
  let grass = 0;
  let turnedInAir = 0;
  let slowedInAir = 0;
  let highest = 0;
  for (let time = 0; time < seconds; time += STEP) {
    followTrack(sim.state, 1, input);
    const was = sim.jump.airborne;
    const { heading, speed } = sim.state;
    advance(sim, input, STEP);
    if (was && sim.jump.airborne) {
      air += STEP;
      turnedInAir = Math.max(turnedInAir, Math.abs(sim.state.heading - heading));
      slowedInAir = Math.max(slowedInAir, Math.abs(sim.state.speed - speed));
    }
    highest = Math.max(highest, sim.jump.y);
    worst = Math.max(worst, sim.nearest.distance);
    if (sim.surface === 'grass') grass++;
  }
  return { sim, air, worst, grass, turnedInAir, slowedInAir, highest };
}

describe('the jump on the lap', () => {
  it('puts every ramp on a straight piece of road, with the flight over before the road bends', () => {
    const pose = { x: 0, z: 0, heading: 0 };
    const reach = CAR.maxSpeed * airTime(CAR.maxSpeed);
    expect(JUMP_RAMPS.length).toBeGreaterThan(0);
    for (const ramp of JUMP_RAMPS) {
      const at = (d: number) => poseAt(ramp.lip + d, pose).heading;
      const lip = at(0);
      // The road turns less than 9° over the ramp and less than 17° over the longest flight.
      expect(Math.abs(at(-JUMP.rise) - lip)).toBeLessThan(0.16);
      expect(Math.abs(at(reach) - lip)).toBeLessThan(0.3);
      expect(ramp.lapLength).toBe(trackLength);
    }
  });

  it('is taken flat out on a lap that stays on the tarmac, with no steering or drive in the air', () => {
    const { air, worst, grass, turnedInAir, slowedInAir, highest } = lapWithRamp(30, true);
    // One flight at top speed lasts about 0.72 s, and one after a boost about 0.85 s (30 s is a
    // lap and a bit, so the first ramp is met twice).
    expect(air).toBeGreaterThan(0.6 * JUMP_RAMPS.length);
    expect(air).toBeLessThan(1.1 * JUMP_RAMPS.length);
    expect(highest).toBeGreaterThan(1);
    expect(worst).toBeLessThan(3.5);
    expect(grass).toBe(0);
    expect(turnedInAir).toBe(0);
    expect(slowedInAir).toBe(0);
  });

  it('is flat when the jump is off (reduced motion): the car never leaves the ground', () => {
    const { air, highest, worst } = lapWithRamp(30, false);
    expect(air).toBe(0);
    expect(highest).toBe(0);
    expect(worst).toBeLessThan(3.5);
  });

  it('draws the height between steps, and forgets a flight when the car is placed', () => {
    const sim = createSim(WORLD, surfaceAt, GRID_POSE, JUMP_RAMPS, BOOST_STRIPS);
    const input: CarInput = { throttle: 0, steer: 0 };
    for (let i = 0; i < 120 * 30 && !sim.jump.airborne; i++) {
      followTrack(sim.state, 1, input);
      advance(sim, input, STEP);
    }
    expect(sim.jump.airborne).toBe(true);
    advance(sim, input, STEP * 1.5);
    const drawn = heightForRender(sim);
    expect(drawn).toBeGreaterThanOrEqual(Math.min(sim.previousY, sim.jump.y));
    expect(drawn).toBeLessThanOrEqual(Math.max(sim.previousY, sim.jump.y));
    placeSim(sim, GRID_POSE);
    expect(sim.jump.airborne).toBe(false);
    expect(heightForRender(sim)).toBe(0);
  });
});
