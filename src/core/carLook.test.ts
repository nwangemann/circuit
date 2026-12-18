import { describe, expect, it } from 'vitest';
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
});

describe('the body', () => {
  it('settles level at a steady speed in a straight line, and does not bob at rest', () => {
    const steady = settle(createCarLook(), { speed: 20, steer: 0, throttle: 1 });
    expect(Math.abs(steady.roll)).toBeLessThan(1e-6);
    expect(Math.abs(steady.pitch)).toBeLessThan(1e-3);
    expect(Math.abs(steady.bob)).toBeLessThanOrEqual(CAR_LOOK.bobDepth);
    const rest = settle(createCarLook(), { speed: 0, steer: 0.5, throttle: 0 });
    expect(rest.bob).toBe(0);
    expect(rest.roll).toBeCloseTo(0, 6);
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
