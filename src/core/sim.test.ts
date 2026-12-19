import { describe, expect, it } from 'vitest';
import { CAR, stepCar, type Body, type CarInput, type CarState, type World } from './car.ts';
import { advance, createSim, placeSim, poseForRender } from './sim.ts';

const STEP = 1 / CAR.stepHz;
const OPEN: World = { colliders: [], bounds: { minX: -1e6, maxX: 1e6, minZ: -1e6, maxZ: 1e6 } };
const tarmac = () => 'tarmac' as const;
const START = { x: 0, z: 0, heading: 0 };

/** A drive with turns in it, as a function of the step number. */
const inputAt = (step: number): CarInput => ({
  throttle: step % 400 < 300 ? 1 : -1,
  steer: Math.sin(step / 60),
});

describe('advance', () => {
  it('gives the same drive whatever the frame rate', () => {
    // The reference: plain fixed steps, no frames at all.
    const reference: CarState = { x: 0, z: 0, heading: 0, speed: 0, steer: 0 };
    const total = 1200;
    for (let i = 0; i < total; i++) stepCar(reference, inputAt(i), STEP, 'tarmac', OPEN);

    for (const frame of [1 / 30, 1 / 60, 1 / 120, 1 / 144, 1 / 50, 1 / 37]) {
      const sim = createSim(OPEN, tarmac, START);
      let done = 0;
      // Feed frames one step's input at a time, so each step sees the input the reference saw.
      while (done < total) {
        sim.accumulator += frame;
        while (sim.accumulator >= STEP - 1e-9 && done < total) {
          sim.accumulator -= STEP;
          const before = sim.accumulator;
          sim.accumulator = STEP;
          expect(advance(sim, inputAt(done), 0)).toBe(1);
          sim.accumulator = Math.max(0, before);
          done++;
        }
      }
      expect(sim.state).toEqual(reference);
    }
  });

  it('asks the ground what is under the car at each step', () => {
    const seen: number[] = [];
    const sim = createSim(
      OPEN,
      (_x, z) => {
        seen.push(z);
        return z > 5 ? 'grass' : 'tarmac';
      },
      START,
    );
    // Once for the start, then once after each step, for the next step to drive on.
    expect(seen).toEqual([0]);
    for (let i = 0; i < 600; i++) advance(sim, { throttle: 1, steer: 0 }, STEP);
    expect(seen).toHaveLength(601);
    expect(seen[600]).toBe(sim.state.z);
    expect(sim.state.speed).toBeCloseTo(CAR.grassSpeed, 6);
  });

  it('runs at most twelve steps after a stall and does not catch up later', () => {
    const sim = createSim(OPEN, tarmac, START);
    expect(advance(sim, { throttle: 1, steer: 0 }, 5)).toBe(12);
    expect(sim.accumulator).toBeLessThan(STEP);
    expect(advance(sim, { throttle: 1, steer: 0 }, STEP)).toBeLessThanOrEqual(1);
    expect(advance(sim, { throttle: 1, steer: 0 }, -1)).toBe(0);
  });
});

describe('contact', () => {
  const WALL: World = {
    colliders: [{ kind: 'box', x: 0, z: 10, halfX: 50, halfZ: 1 }],
    bounds: OPEN.bounds,
  };

  it('keeps the hardest hit of a frame, even when later steps of the frame barely touch', () => {
    const sim = createSim(WALL, tarmac, { x: 0, z: 10 - 1 - CAR.radius - 0.1, heading: 0 });
    sim.state.speed = 20;
    expect(advance(sim, { throttle: 0, steer: 0 }, 1 / 30)).toBe(4);
    expect(sim.contact.touching).toBe(true);
    expect(sim.contact.impact).toBeGreaterThan(19);
    expect(sim.contact.z).toBeCloseTo(9, 6);
  });
});

describe('poseForRender', () => {
  it('draws between the last two steps, by how far into the next step the frame is', () => {
    const sim = createSim(OPEN, tarmac, START);
    sim.state.speed = 12;
    advance(sim, { throttle: 0, steer: 0 }, STEP * 1.5);
    const out = poseForRender(sim, { x: 0, z: 0, heading: 0 });
    expect(out.z).toBeCloseTo((sim.previous.z + sim.state.z) / 2, 9);
    expect(out.z).toBeGreaterThan(sim.previous.z);
    expect(out.z).toBeLessThan(sim.state.z);
  });

  it('turns the heading the short way across ±π', () => {
    const sim = createSim(OPEN, tarmac, START);
    sim.previous.heading = Math.PI - 0.1;
    sim.state.heading = -Math.PI + 0.1;
    sim.accumulator = STEP / 2;
    const out = poseForRender(sim, { x: 0, z: 0, heading: 0 });
    expect(Math.abs(out.heading)).toBeCloseTo(Math.PI, 6);
  });

  it('moves smoothly at a frame rate that does not divide the step rate', () => {
    const sim = createSim(OPEN, tarmac, START);
    sim.state.speed = 20;
    const out = { x: 0, z: 0, heading: 0 };
    let last = 0;
    const moves: number[] = [];
    for (let frame = 0; frame < 200; frame++) {
      advance(sim, { throttle: 1, steer: 0 }, 1 / 144);
      poseForRender(sim, out);
      if (frame > 5) moves.push(out.z - last);
      last = out.z;
    }
    // Every frame moves forward, by about speed ÷ 144, never by nothing and never by double.
    for (let i = 1; i < moves.length; i++) {
      expect(moves[i]!).toBeGreaterThan(0.1);
      expect(moves[i]! / moves[i - 1]!).toBeGreaterThan(0.9);
      expect(moves[i]! / moves[i - 1]!).toBeLessThan(1.1);
    }
  });
});

const runWith = (others: Body[]) => {
  const sim = createSim(OPEN, tarmac, START);
  sim.others = others;
  for (let i = 0; i < 1200; i++) advance(sim, inputAt(i), STEP);
  return sim.state;
};

describe('the AI cars', () => {
  it('changes nothing while they are off or absent', () => {
    const off: Body = { on: false, x: 0, z: 5, vx: 0, vz: 0, r: 1.1 };
    expect(runWith([off])).toEqual(runWith([]));
  });

  it('pushes the car out of each of two cars, and says which it touched', () => {
    const sim = createSim(OPEN, tarmac, START);
    const gap = 2 * CAR.radius - 0.2;
    const left: Body = { on: true, x: gap, z: 0, vx: 0, vz: 0, r: CAR.radius };
    const right: Body = { on: true, x: 0, z: gap, vx: 0, vz: 0, r: CAR.radius };
    sim.others = [left, right];
    advance(sim, { throttle: 0, steer: 0 }, STEP);
    expect(Math.hypot(sim.state.x - left.x, sim.state.z - left.z)).toBeGreaterThanOrEqual(
      2 * CAR.radius - 1e-6,
    );
    expect(Math.hypot(sim.state.x - right.x, sim.state.z - right.z)).toBeGreaterThanOrEqual(
      2 * CAR.radius - 1e-6,
    );
    expect(sim.bump.touching).toBe(true);

    sim.others = [right, { ...left, on: false }];
    placeSim(sim, { x: 0, z: 0, heading: 0 });
    right.z = 2 * CAR.radius + 0.1;
    sim.state.speed = 20;
    advance(sim, { throttle: 0, steer: 0 }, STEP);
    expect(sim.bumped).toBe(0);
    expect(sim.bump.impact).toBeGreaterThan(10);
    expect(sim.contact.impact).toBeGreaterThanOrEqual(sim.bump.impact);
    sim.others = [];
    advance(sim, { throttle: 0, steer: 0 }, STEP);
    expect(sim.bump.touching).toBe(false);
    expect(sim.bumped).toBe(-1);
  });
});
