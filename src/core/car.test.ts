import { describe, expect, it } from 'vitest';
import { CAR, stepCar, wrapAngle, type CarInput, type CarState, type World } from './car.ts';

const DT = 1 / CAR.stepHz;
const OPEN: World = {
  colliders: [],
  bounds: { minX: -1e6, maxX: 1e6, minZ: -1e6, maxZ: 1e6 },
};
const car = (over: Partial<CarState> = {}): CarState => ({
  x: 0,
  z: 0,
  heading: 0,
  speed: 0,
  steer: 0,
  ...over,
});
const FULL: CarInput = { throttle: 1, steer: 0 };
const BRAKE: CarInput = { throttle: -1, steer: 0 };

function run(
  state: CarState,
  input: CarInput,
  seconds: number,
  surface: 'tarmac' | 'grass' = 'tarmac',
  world: World = OPEN,
  each?: (s: CarState) => void,
) {
  const steps = Math.round(seconds * CAR.stepHz);
  for (let i = 0; i < steps; i++) {
    stepCar(state, input, DT, surface, world);
    each?.(state);
  }
  return state;
}

/** The radius of the circle the car turns at a speed with the wheel hard over, from the turn rate. */
function turningRadius(speed: number): number {
  const s = car({ speed, steer: 1 });
  const before = s.heading;
  stepCar(s, { throttle: 0, steer: 1 }, 1e-4, 'tarmac', OPEN);
  return (s.speed * 1e-4) / Math.abs(wrapAngle(s.heading - before));
}

const WALLED: World = {
  colliders: [
    { kind: 'box', x: 0, z: 20, halfX: 6, halfZ: 2 },
    { kind: 'circle', x: 30, z: 0, r: 3 },
  ],
  bounds: { minX: -50, maxX: 50, minZ: -50, maxZ: 50 },
};
const inside = (s: CarState) =>
  (Math.abs(s.x) < 6 + CAR.radius - 1e-6 &&
    Math.abs(s.z - 20) < 2 + CAR.radius - 1e-6 &&
    // Off a corner the circle may be within both spans and still clear of the corner.
    (Math.abs(s.x) <= 6 ||
      Math.abs(s.z - 20) <= 2 ||
      Math.hypot(Math.abs(s.x) - 6, Math.abs(s.z - 20) - 2) < CAR.radius - 1e-6)) ||
  Math.hypot(s.x - 30, s.z) < 3 + CAR.radius - 1e-6;
const outside = (s: CarState) =>
  Math.abs(s.x) > 50 - CAR.radius + 1e-6 || Math.abs(s.z) > 50 - CAR.radius + 1e-6;

describe('speed', () => {
  it('reaches 26 m/s on tarmac in about 1.9 s and never exceeds it', () => {
    const s = car();
    let top = 0;
    let reachedAt = Infinity;
    let t = 0;
    run(s, FULL, 4, 'tarmac', OPEN, (c) => {
      t += DT;
      top = Math.max(top, c.speed);
      if (c.speed >= CAR.maxSpeed && reachedAt === Infinity) reachedAt = t;
    });
    expect(top).toBeLessThanOrEqual(CAR.maxSpeed + 1e-9);
    expect(s.speed).toBeCloseTo(26, 6);
    expect(reachedAt).toBeGreaterThan(1.8);
    expect(reachedAt).toBeLessThan(2);
  });

  it('settles at 11 m/s on grass', () => {
    const s = run(car(), FULL, 4, 'grass');
    expect(s.speed).toBeCloseTo(11, 6);
  });

  it('loses speed gradually, not at once, when it runs onto grass', () => {
    const s = car({ speed: 26 });
    stepCar(s, FULL, DT, 'grass', OPEN);
    expect(s.speed).toBeGreaterThan(25.5);
    run(s, FULL, 4, 'grass');
    expect(s.speed).toBeCloseTo(11, 6);
  });

  it('stops from 26 m/s in 11 to 12 m, then reverses to 7 m/s and no faster', () => {
    const s = car({ speed: 26 });
    let stoppedAt: number | null = null;
    let slowest = 0;
    run(s, BRAKE, 5, 'tarmac', OPEN, (c) => {
      if (stoppedAt === null && c.speed <= 0) stoppedAt = c.z;
      slowest = Math.min(slowest, c.speed);
    });
    expect(stoppedAt).not.toBeNull();
    expect(stoppedAt!).toBeGreaterThan(11);
    expect(stoppedAt!).toBeLessThan(12);
    expect(slowest).toBeCloseTo(-CAR.reverseSpeed, 6);
    expect(s.speed).toBeCloseTo(-7, 6);
  });

  it('coasts to a stop with no throttle, from either direction, and stays there', () => {
    const forward = run(car({ speed: 6 }), { throttle: 0, steer: 0 }, 3);
    expect(forward.speed).toBe(0);
    const backward = run(car({ speed: -6 }), { throttle: 0, steer: 0 }, 3);
    expect(backward.speed).toBe(0);
    const z = backward.z;
    run(backward, { throttle: 0, steer: 1 }, 1);
    expect(backward.z).toBe(z);
  });

  it('brakes a reversing car when the throttle is pressed, before driving off', () => {
    const s = car({ speed: -7 });
    stepCar(s, FULL, DT, 'tarmac', OPEN);
    expect(s.speed).toBeCloseTo(-7 + CAR.brake * DT, 9);
    run(s, FULL, 1);
    expect(s.speed).toBeGreaterThan(5);
  });
});

describe('steering', () => {
  it("goes toward −X, the car's right, when steering right at heading 0", () => {
    const forward = run(car({ speed: 10 }), { throttle: 1, steer: 1 }, 1);
    expect(forward.x).toBeLessThan(-1);
    expect(forward.heading).toBeLessThan(0);
  });

  it('steers the natural way in reverse: right lock backs the tail round to the right', () => {
    const backward = run(car({ speed: -5 }), { throttle: -1, steer: 1 }, 1);
    expect(backward.z).toBeLessThan(0);
    // The nose swings left (toward +X) while the car backs toward its right (−X), as a road
    // car does. Forward and reverse on the same lock follow the same circle.
    expect(backward.heading).toBeGreaterThan(0.3);
    expect(backward.x).toBeLessThan(-0.3);
  });

  it('moves forward along (sin h, cos h)', () => {
    const s = run(car({ heading: Math.PI / 2 }), FULL, 1);
    expect(s.x).toBeGreaterThan(5);
    expect(s.z).toBeCloseTo(0, 6);
  });

  it('follows the input a little behind', () => {
    const s = car({ speed: 10 });
    stepCar(s, { throttle: 0, steer: 1 }, DT, 'tarmac', OPEN);
    expect(s.steer).toBeCloseTo(CAR.steerRate * DT, 9);
    run(s, { throttle: 0, steer: 1 }, 1.5);
    expect(s.steer).toBeGreaterThan(0.99);
    expect(s.steer).toBeLessThanOrEqual(1);
  });

  it('turns a 4.5 m circle when crawling and a wide one flat out', () => {
    expect(turningRadius(0.5)).toBeCloseTo(4.8, 1);
    expect(turningRadius(26)).toBeCloseTo(20.1, 1);
  });

  it('keeps the heading in (−π, π]', () => {
    const s = car({ speed: 10 });
    run(s, { throttle: 1, steer: -1 }, 20, 'tarmac', OPEN, (c) => {
      expect(c.heading).toBeGreaterThan(-Math.PI);
      expect(c.heading).toBeLessThanOrEqual(Math.PI);
    });
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI, 12);
    expect(wrapAngle(-Math.PI)).toBe(Math.PI);
  });
});

describe('solid things', () => {
  it('stop a car driven straight at a wall, outside it and slowed', () => {
    const s = car({ speed: 26 });
    let before = s.speed;
    let afterFirstTouch: number | null = null;
    run(s, FULL, 3, 'tarmac', WALLED, (c) => {
      expect(inside(c)).toBe(false);
      if (afterFirstTouch === null && c.speed < before) afterFirstTouch = c.speed;
      before = c.speed;
    });
    expect(afterFirstTouch).toBeCloseTo(26 * CAR.wallKeep, 6);
    expect(s.z).toBeCloseTo(20 - 2 - CAR.radius, 6);
    expect(s.speed).toBeLessThan(1);
  });

  it('take speed off once in a step, however many things are touched', () => {
    const corner: World = {
      colliders: [
        { kind: 'box', x: 0, z: 3, halfX: 5, halfZ: 1 },
        { kind: 'box', x: 3, z: 0, halfX: 1, halfZ: 5 },
      ],
      bounds: WALLED.bounds,
    };
    const s = car({ x: 1.2, z: 1.2, heading: Math.PI / 4, speed: 10 });
    stepCar(s, { throttle: 0, steer: 0 }, DT, 'tarmac', corner);
    expect(s.speed).toBeCloseTo((10 - CAR.coast * DT) * CAR.wallKeep, 9);
  });

  it('never leave the car inside a collider or outside the boundary, from any direction', () => {
    for (let k = 0; k < 48; k++) {
      const heading = wrapAngle((k / 48) * 2 * Math.PI);
      for (const start of [
        { x: 0, z: 0 },
        { x: 15, z: 8 },
        { x: -20, z: 30 },
        { x: 40, z: -40 },
      ]) {
        const s = car({ ...start, heading, speed: 26 });
        run(s, { throttle: 1, steer: k % 3 === 0 ? 0.3 : 0 }, 6, 'tarmac', WALLED, (c) => {
          if (inside(c) || outside(c))
            throw new Error(`left at ${c.x}, ${c.z} from heading ${heading}`);
        });
      }
    }
  });

  it('push a car out of the corner of a box along the line from the corner', () => {
    const s = car({ x: 6.5, z: 17.5, speed: 0 });
    stepCar(s, { throttle: 0, steer: 0 }, DT, 'tarmac', WALLED);
    expect(Math.hypot(s.x - 6, s.z - 18)).toBeCloseTo(CAR.radius, 6);
    expect(s.x).toBeGreaterThan(6.5);
    expect(s.z).toBeLessThan(17.5);
  });

  it('let a car reverse away from a wall it has driven into', () => {
    const s = run(car({ speed: 20 }), FULL, 3, 'tarmac', WALLED);
    run(s, BRAKE, 2, 'tarmac', WALLED);
    expect(s.z).toBeLessThan(20 - 2 - CAR.radius - 3);
  });

  it('allocate nothing a caller can see: the same objects come back changed', () => {
    const s = car({ speed: 5 });
    const input = { throttle: 1, steer: 0.5 };
    stepCar(s, input, DT, 'tarmac', WALLED);
    expect(input).toEqual({ throttle: 1, steer: 0.5 });
    expect(s.z).toBeGreaterThan(0);
  });
});
