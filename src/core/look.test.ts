import { describe, expect, it } from 'vitest';
import { LOOK, ROAD, curbGlow, shoulder, TUNNEL_LIGHT, tunnelGlow } from './look.ts';

describe('shoulder', () => {
  it('rises all the way, without a step at the knee, and never reaches 1', () => {
    let last = shoulder(LOOK.knee);
    expect(shoulder(LOOK.knee + 1e-6) - last).toBeLessThan(2e-6);
    for (let x = LOOK.knee + 0.05; x < 12; x += 0.05) {
      const y = shoulder(x);
      expect(y).toBeGreaterThan(last);
      expect(y).toBeLessThan(1);
      last = y;
    }
  });
});

describe('the curbs answering the car', () => {
  const { near, reach, fade, fullSpeed } = ROAD.curbs;

  it('lights a block in full beside a moving car, and not at all beyond its reach', () => {
    expect(curbGlow(0, near, fullSpeed, 1 / 60)).toBe(1);
    expect(curbGlow(0, 0, 2 * fullSpeed, 1 / 60)).toBe(1);
    expect(curbGlow(0, reach, fullSpeed, 1 / 60)).toBe(0);
    expect(curbGlow(0, 50, fullSpeed, 1 / 60)).toBe(0);
    const part = curbGlow(0, (near + reach) / 2, fullSpeed, 1 / 60);
    expect(part).toBeGreaterThan(0);
    expect(part).toBeLessThan(1);
  });

  it('leaves the curbs alone beside a parked car, and lights them in reverse', () => {
    expect(curbGlow(0, 0, 0, 1 / 60)).toBe(0);
    expect(curbGlow(0, 0, -fullSpeed, 1 / 60)).toBe(1);
    expect(curbGlow(0, 0, fullSpeed / 2, 1 / 60)).toBeCloseTo(0.5, 10);
  });

  it('fades once the car has gone, to nothing, whatever the frame rate', () => {
    expect(curbGlow(1, 50, fullSpeed, fade)).toBeCloseTo(Math.exp(-1), 10);
    let slow = 1;
    for (let i = 0; i < 30; i++) slow = curbGlow(slow, 50, 0, 1 / 30);
    let fast = 1;
    for (let i = 0; i < 120; i++) fast = curbGlow(fast, 50, 0, 1 / 120);
    expect(slow).toBeCloseTo(fast, 6);
    let level = 1;
    for (let i = 0; i < 600; i++) level = curbGlow(level, 50, 0, 1 / 60);
    expect(level).toBe(0);
  });
});

describe('the tunnel answering the car', () => {
  const { idle, fade } = TUNNEL_LIGHT;
  it('falls from full to idle in the fade time, whatever the frame rate, and never below idle', () => {
    let slow = 1;
    for (let i = 0; i < 30; i++) slow = tunnelGlow(slow, 50, fade / 30);
    let fast = 1;
    for (let i = 0; i < 120; i++) fast = tunnelGlow(fast, 50, fade / 120);
    expect(slow).toBeCloseTo(idle, 6);
    expect(fast).toBeCloseTo(idle, 6);
    expect(tunnelGlow(1, 50, fade / 2)).toBeCloseTo((1 + idle) / 2, 10);
    expect(tunnelGlow(idle, 50, 10)).toBe(idle);
  });
});
