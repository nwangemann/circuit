import { describe, expect, it } from 'vitest';
import {
  BOOST,
  CAR,
  boostLevel,
  createContact,
  onStrip,
  stepCar,
  tarmacTop,
  wrapAngle,
  type CarInput,
  type CarState,
  type Strip,
  type World,
} from './car.ts';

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

const degrees = (d: number) => (d * Math.PI) / 180;
const COAST: CarInput = { throttle: 0, steer: 0 };
/** A wall along the x axis; the car meets its near face at this z. Heading 90° runs along it. */
const LONG_WALL: World = {
  colliders: [{ kind: 'box', x: 0, z: 12, halfX: 200, halfZ: 2 }],
  bounds: OPEN.bounds,
};
const LONG_WALL_FACE = 12 - 2 - CAR.radius;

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

  it('take a head-on touch off once in a step, however many things are touched', () => {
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

  it('let a glancing touch slide along the wall and cost almost nothing', () => {
    const s = car({ x: -40, z: LONG_WALL_FACE - 0.5, heading: degrees(90 - 10), speed: 26 });
    run(s, COAST, 1, 'tarmac', LONG_WALL);
    const free = 26 - CAR.coast;
    expect(s.speed).toBeGreaterThan(free * 0.95);
    expect(s.speed).toBeLessThan(free);
    // It has run along the wall, against it, and now points along it.
    expect(s.x).toBeGreaterThan(-40 + 22);
    expect(s.z).toBeCloseTo(LONG_WALL_FACE, 1);
    expect(Math.abs(wrapAngle(s.heading - Math.PI / 2))).toBeLessThan(degrees(2));
  });

  it('take more speed off the harder the angle', () => {
    const kept = [5, 10, 20, 30, 45, 60, 75, 90].map((angle) => {
      const s = car({ x: -40, z: LONG_WALL_FACE - 0.2, heading: degrees(90 - angle), speed: 26 });
      run(s, COAST, 0.5, 'tarmac', LONG_WALL);
      return s.speed / (26 - CAR.coast * 0.5);
    });
    for (let i = 1; i < kept.length; i++) {
      // Strictly less while there is speed left; past about 70° the car simply stops.
      if (kept[i - 1]! > 0) expect(kept[i]!).toBeLessThan(kept[i - 1]!);
      else expect(kept[i]!).toBe(0);
    }
    expect(kept[0]!).toBeGreaterThan(0.98); // 5°
    expect(kept[1]!).toBeGreaterThan(0.95); // 10°
    expect(kept[3]!).toBeGreaterThan(0.7); // 30°
    expect(kept[4]!).toBeGreaterThan(0.4); // 45°
    expect(kept[4]!).toBeLessThan(0.8);
    expect(kept[7]!).toBeLessThan(0.01); // head-on
  });

  it('turn a car held against a wall at an angle until it can drive away along it', () => {
    const s = car({ x: 0, z: LONG_WALL_FACE - 0.2, heading: degrees(90 - 70), speed: 20 });
    run(s, FULL, 3, 'tarmac', LONG_WALL);
    expect(s.speed).toBeGreaterThan(15);
    expect(s.x).toBeGreaterThan(20);
  });

  it('slide along the boundary the same way, forward and in reverse', () => {
    const forward = car({ x: 0, z: 50 - CAR.radius - 0.3, heading: degrees(80), speed: 26 });
    run(forward, COAST, 1, 'tarmac', WALLED);
    expect(forward.speed).toBeGreaterThan((26 - CAR.coast) * 0.95);
    expect(forward.z).toBeLessThanOrEqual(50 - CAR.radius);

    // Backing toward +Z at 10° to the edge: travel is the reverse of the heading.
    const backward = car({ x: 0, z: 50 - CAR.radius - 0.1, heading: degrees(-100), speed: -7 });
    run(backward, { throttle: -1, steer: 0 }, 1, 'tarmac', WALLED);
    expect(backward.speed).toBeLessThan(-6.5);
    expect(backward.x).toBeGreaterThan(5);
    expect(backward.z).toBeLessThanOrEqual(50 - CAR.radius);
  });

  it('leave a car that only brushes past, moving away, untouched in speed and heading', () => {
    const s = car({ x: 0, z: LONG_WALL_FACE + 0.05, heading: degrees(90 + 20), speed: 10 });
    stepCar(s, COAST, DT, 'tarmac', LONG_WALL);
    expect(s.z).toBeLessThanOrEqual(LONG_WALL_FACE);
    expect(s.heading).toBeCloseTo(degrees(110), 9);
    expect(s.speed).toBeCloseTo(10 - CAR.coast * DT, 9);
  });

  it('report a hit: where the car touched and how fast it was going into the wall', () => {
    const contact = createContact();
    const s = car({ x: 3, z: LONG_WALL_FACE - 0.05, heading: 0, speed: 20 });
    stepCar(s, COAST, DT, 'tarmac', LONG_WALL, contact);
    expect(contact.touching).toBe(true);
    expect(contact.x).toBeCloseTo(3, 6);
    expect(contact.z).toBeCloseTo(12 - 2, 6);
    expect(contact.impact).toBeCloseTo(20 - CAR.coast * DT, 6);
    expect(contact.scrape).toBeCloseTo(0, 6);
  });

  it('report a scrape: little impact and nearly all the speed along the wall', () => {
    const contact = createContact();
    const s = car({ x: 0, z: LONG_WALL_FACE - 0.01, heading: degrees(90 - 5), speed: 20 });
    stepCar(s, COAST, DT, 'tarmac', LONG_WALL, contact);
    expect(contact.touching).toBe(true);
    expect(contact.impact).toBeGreaterThan(1);
    expect(contact.impact).toBeLessThan(2);
    expect(contact.scrape).toBeGreaterThan(19);
    // A second later it is still sliding along the wall, touching, with no impact to speak of.
    // Held against the wall by a little right lock (the wall is on the car's right), it keeps
    // scraping: touches come every step or two, with no impact to speak of.
    const lean: CarInput = { throttle: 1, steer: 0.2 };
    run(s, lean, 1, 'tarmac', LONG_WALL);
    let touches = 0;
    let hardest = 0;
    let scrape = 0;
    for (let i = 0; i < 24; i++) {
      stepCar(s, lean, DT, 'tarmac', LONG_WALL, contact);
      if (!contact.touching) continue;
      touches++;
      hardest = Math.max(hardest, contact.impact);
      scrape = contact.scrape;
    }
    expect(touches).toBeGreaterThan(6);
    expect(hardest).toBeLessThan(1);
    expect(scrape).toBeGreaterThan(20);
  });

  it('report nothing when the car is clear, and clear the last report', () => {
    const contact = createContact();
    const s = car({ x: 0, z: LONG_WALL_FACE - 0.05, heading: 0, speed: 20 });
    stepCar(s, COAST, DT, 'tarmac', LONG_WALL, contact);
    expect(contact.touching).toBe(true);
    const away = car({ x: 0, z: 0, heading: Math.PI, speed: 5 });
    stepCar(away, COAST, DT, 'tarmac', LONG_WALL, contact);
    expect(contact).toMatchObject({ touching: false, impact: 0, scrape: 0 });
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

describe('the boost', () => {
  const STRIP: Strip = { from: 395, length: 6, halfWidth: 5, lapLength: 400 };

  it('knows its strip, across the start line too, and only as wide as it is', () => {
    expect(onStrip(396, 0, STRIP)).toBe(true);
    expect(onStrip(0.5, 4.9, STRIP)).toBe(true);
    expect(onStrip(1.5, 0, STRIP)).toBe(false);
    expect(onStrip(394, 0, STRIP)).toBe(false);
    expect(onStrip(396, 5.1, STRIP)).toBe(false);
  });

  it('lifts the tarmac limit by about 30% while there is boost in hand', () => {
    expect(tarmacTop(0)).toBe(CAR.maxSpeed);
    expect(tarmacTop(0.01)).toBeCloseTo(CAR.maxSpeed * BOOST.top);
    expect(BOOST.top).toBeGreaterThan(1.2);
    expect(BOOST.top).toBeLessThan(1.4);
  });

  it('shows in full until its last half second, then lets go', () => {
    expect(boostLevel(BOOST.seconds)).toBe(1);
    expect(boostLevel(BOOST.fade / 2)).toBeCloseTo(0.5);
    expect(boostLevel(0)).toBe(0);
  });

  it('lets the car pass its top speed under the lifted limit, and no further', () => {
    const state: CarState = { x: 0, z: 0, heading: 0, speed: CAR.maxSpeed, steer: 0 };
    const input = { throttle: 1, steer: 0 };
    const dt = 1 / CAR.stepHz;
    for (let i = 0; i < CAR.stepHz * 2; i++) {
      stepCar(state, input, dt, 'tarmac', OPEN, undefined, tarmacTop(1));
    }
    expect(state.speed).toBeCloseTo(CAR.maxSpeed * BOOST.top, 1);
    // Once the boost is spent the extra speed comes off gradually, never in one step.
    stepCar(state, input, dt, 'tarmac', OPEN);
    expect(state.speed).toBeGreaterThan(CAR.maxSpeed * BOOST.top - 0.2);
    for (let i = 0; i < CAR.stepHz * 3; i++) stepCar(state, input, dt, 'tarmac', OPEN);
    expect(state.speed).toBeCloseTo(CAR.maxSpeed, 5);
  });

  it('does nothing on grass', () => {
    const state: CarState = { x: 0, z: 0, heading: 0, speed: CAR.grassSpeed, steer: 0 };
    const dt = 1 / CAR.stepHz;
    for (let i = 0; i < CAR.stepHz; i++) {
      stepCar(state, { throttle: 1, steer: 0 }, dt, 'grass', OPEN, undefined, tarmacTop(1));
    }
    expect(state.speed).toBeCloseTo(CAR.grassSpeed, 5);
  });
});
