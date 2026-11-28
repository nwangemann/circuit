import { describe, expect, it } from 'vitest';
import { CAR, stepCar, type CarInput, type CarState, type World } from './car.ts';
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
  it('runs one step per 1/120 s, and four for a frame of 1/30 s', () => {
    const sim = createSim(OPEN, tarmac, START);
    expect(advance(sim, { throttle: 1, steer: 0 }, STEP)).toBe(1);
    expect(advance(sim, { throttle: 1, steer: 0 }, 1 / 30)).toBe(4);
    expect(advance(sim, { throttle: 1, steer: 0 }, STEP / 2)).toBe(0);
    expect(advance(sim, { throttle: 1, steer: 0 }, STEP / 2)).toBe(1);
  });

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

  it('gives exactly the four-step result for one call of 1/30 s', () => {
    const input: CarInput = { throttle: 1, steer: 0.4 };
    const manual: CarState = { x: 0, z: 0, heading: 0, speed: 12, steer: 0 };
    const sim = createSim(OPEN, tarmac, START);
    sim.state.speed = 12;
    for (let frame = 0; frame < 90; frame++) {
      for (let i = 0; i < 4; i++) stepCar(manual, input, STEP, 'tarmac', OPEN);
      expect(advance(sim, input, 1 / 30)).toBe(4);
      expect(sim.state).toEqual(manual);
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

  it('is clear again after a frame in which nothing was touched', () => {
    const sim = createSim(WALL, tarmac, { x: 0, z: 10 - 1 - CAR.radius - 0.1, heading: 0 });
    sim.state.speed = 20;
    advance(sim, { throttle: 0, steer: 0 }, 1 / 30);
    for (let i = 0; i < 120; i++) advance(sim, { throttle: -1, steer: 0 }, 1 / 60);
    expect(sim.state.z).toBeLessThan(5);
    expect(sim.contact).toMatchObject({ touching: false, impact: 0, scrape: 0 });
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

describe('placeSim', () => {
  it('puts the car at a pose, at rest, with nothing left over', () => {
    const sim = createSim(OPEN, tarmac, START);
    for (let i = 0; i < 100; i++) advance(sim, { throttle: 1, steer: 1 }, 1 / 50);
    placeSim(sim, { x: 70, z: 38, heading: Math.PI });
    expect(sim.state).toEqual({ x: 70, z: 38, heading: Math.PI, speed: 0, steer: 0 });
    expect(sim.previous).toEqual(sim.state);
    expect(sim.accumulator).toBe(0);
    expect(poseForRender(sim, { x: 0, z: 0, heading: 0 })).toEqual({
      x: 70,
      z: 38,
      heading: Math.PI,
    });
  });
});
