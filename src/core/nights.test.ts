import { describe, expect, it } from 'vitest';
import { DAWN_CLOCK, NIGHTS, dawnLevel, nightFor } from './nights';
import { AFTERGLOW, SKY_STOPS } from './sky';

describe('nights', () => {
  it('night 7 is today’s sky', () => {
    const n = NIGHTS[6]!;
    expect(n.stops).toEqual(SKY_STOPS.map((s) => s.colour));
    expect(n.light).toBe('skyLight');
    expect(n.lobes).toEqual(AFTERGLOW.lobes.map((l) => l.colour));
    expect(n.stars).toBe(1);
  });
  it('spreads the stops over the nights', () => {
    expect(nightFor(6, 7)).toBe(NIGHTS[6]);
    expect(nightFor(0, 7)).toBe(NIGHTS[0]);
  });
  it('dawn rises, holds and falls', () => {
    expect(dawnLevel(-1)).toBe(0);
    expect(dawnLevel(DAWN_CLOCK.rise + DAWN_CLOCK.hold + DAWN_CLOCK.fall + 1)).toBe(0);
    expect(dawnLevel(20)).toBe(1);
  });
});
