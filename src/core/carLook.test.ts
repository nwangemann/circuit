import { describe, expect, it } from 'vitest';
import { CAR } from './car.ts';
import { CAR_LOOK, brakeLit, createCarLook, stepCarLook, type CarLook } from './carLook.ts';

const DT = 1 / 60;

function settle(
  look: CarLook,
  car: { speed: number; steer: number; throttle: number },
  reduced = false,
): CarLook {
  for (let i = 0; i < 120; i++) stepCarLook(look, car, DT, i * DT, reduced);
  return look;
}

describe('the wheels', () => {
  it('steer the front wheels the way the car turns: right is a smaller heading', () => {
    const look = createCarLook();
    stepCarLook(look, { speed: 10, steer: 1, throttle: 1 }, DT, 0, false);
    expect(look.wheelYaw).toBeCloseTo(-CAR_LOOK.steerLock, 10);
    stepCarLook(look, { speed: 10, steer: -0.5, throttle: 1 }, DT, 0, false);
    expect(look.wheelYaw).toBeCloseTo(CAR_LOOK.steerLock / 2, 10);
  });

  it('roll the distance travelled: the top of a wheel moves forward going forward', () => {
    const look = createCarLook();
    stepCarLook(look, { speed: 0.44, steer: 0, throttle: 1 }, 0.5, 0, false);
    // 0.22 m on a 0.44 m radius is half a radian; positive about x tips the top toward +Z.
    expect(look.frontSpin).toBeCloseTo(0.5, 10);
    expect(look.rearSpin).toBeCloseTo(0.22 / 0.5, 10);
  });

  it('roll backward in reverse, and keep the angle in one turn', () => {
    const look = createCarLook();
    stepCarLook(look, { speed: -1, steer: 0, throttle: -1 }, 0.1, 0, false);
    expect(look.frontSpin).toBeGreaterThan(Math.PI);
    for (let i = 0; i < 500; i++)
      stepCarLook(look, { speed: 26, steer: 0, throttle: 1 }, DT, 0, false);
    expect(look.frontSpin).toBeGreaterThanOrEqual(0);
    expect(look.frontSpin).toBeLessThan(2 * Math.PI);
  });

  it('turn under reduced motion too', () => {
    const look = createCarLook();
    stepCarLook(look, { speed: 10, steer: 1, throttle: 1 }, DT, 0, true);
    expect(look.wheelYaw).not.toBe(0);
    expect(look.frontSpin).toBeGreaterThan(0);
  });
});

describe('the body', () => {
  it('rolls toward the outside of the turn, more with speed', () => {
    const right = settle(createCarLook(), { speed: CAR.maxSpeed, steer: 1, throttle: 1 });
    // Turning right the outside is the left (+X), which a negative roll about z tips toward.
    expect(right.roll).toBeCloseTo(-CAR_LOOK.rollMax, 3);
    const slow = settle(createCarLook(), { speed: CAR.maxSpeed / 2, steer: -1, throttle: 1 });
    expect(slow.roll).toBeCloseTo(CAR_LOOK.rollMax / 2, 3);
  });

  it('lifts its nose accelerating and dips it braking, within the limit', () => {
    const look = createCarLook();
    let speed = 0;
    for (let i = 0; i < 30; i++) {
      speed += 8 * DT;
      stepCarLook(look, { speed, steer: 0, throttle: 1 }, DT, 0, false);
    }
    // Nose up is a negative rotation about x.
    expect(look.pitch).toBeLessThan(-0.02);
    expect(look.pitch).toBeGreaterThanOrEqual(-CAR_LOOK.pitchMax);
    for (let i = 0; i < 30; i++) {
      speed -= 30 * DT;
      stepCarLook(look, { speed, steer: 0, throttle: -1 }, DT, 0, false);
    }
    expect(look.pitch).toBeGreaterThan(0.04);
    expect(look.pitch).toBeLessThanOrEqual(CAR_LOOK.pitchMax);
  });

  it('settles level at a steady speed in a straight line, and does not bob at rest', () => {
    const steady = settle(createCarLook(), { speed: 20, steer: 0, throttle: 1 });
    expect(Math.abs(steady.roll)).toBeLessThan(1e-6);
    expect(Math.abs(steady.pitch)).toBeLessThan(1e-3);
    expect(Math.abs(steady.bob)).toBeLessThanOrEqual(CAR_LOOK.bobDepth);
    const rest = settle(createCarLook(), { speed: 0, steer: 0.5, throttle: 0 });
    expect(rest.bob).toBe(0);
    expect(rest.roll).toBeCloseTo(0, 6);
  });

  it('holds still under reduced motion', () => {
    const look = settle(createCarLook(), { speed: CAR.maxSpeed, steer: 1, throttle: -1 }, true);
    expect([look.roll, look.pitch, look.bob]).toEqual([0, 0, 0]);
  });
});

describe('the brake light', () => {
  it('is lit braking while rolling forward, and only then', () => {
    expect(brakeLit(-1, 10)).toBe(true);
    expect(brakeLit(-0.3, 0.6)).toBe(true);
    expect(brakeLit(-1, 0.4)).toBe(false);
    expect(brakeLit(-1, -3)).toBe(false);
    expect(brakeLit(0, 10)).toBe(false);
    expect(brakeLit(1, 10)).toBe(false);
  });
});
