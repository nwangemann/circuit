import { describe, expect, it } from 'vitest';
import {
  DAWN,
  DAWN_CLOCK,
  DAWN_LIFT,
  NIGHTS,
  dawnLevel,
  dawnLift,
  evenTint,
  nightFor,
} from './nights';
import { PALETTE } from './palette';
import { AFTERGLOW, SKY_STOPS } from './sky';

describe('nights', () => {
  it('night 7 is today’s sky', () => {
    const n = NIGHTS[6]!;
    expect(n.stops).toEqual(SKY_STOPS.map((s) => s.colour));
    expect(n.light).toBe('skyLight');
    expect(n.lobes).toEqual(AFTERGLOW.lobes.map((l) => l.colour));
    expect(n.stars).toBe(1);
    expect(PALETTE[n.tint]).toBe('#ffffff');
  });
  it('gives every other night and the dawn a tint of its own', () => {
    const tints = [...NIGHTS.slice(0, 6), DAWN].map((n) => PALETTE[n.tint]);
    expect(new Set(tints).size).toBe(7);
    expect(tints).not.toContain('#ffffff');
  });
  it('evens a tint to a luminance of 1', () => {
    const t = evenTint([1, 0.6, 0.3]);
    expect(0.2126 * t[0] + 0.7152 * t[1] + 0.0722 * t[2]).toBeCloseTo(1, 10);
    expect(evenTint([1, 1, 1])).toEqual([1, 1, 1]);
    expect(evenTint([0, 0, 0])).toEqual([0, 0, 0]);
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
  it('first light lasts about a minute and lifts the sky light only while it shows', () => {
    expect(DAWN_CLOCK.rise + DAWN_CLOCK.hold + DAWN_CLOCK.fall).toBeGreaterThanOrEqual(55);
    expect(dawnLift(0)).toBe(1);
    expect(dawnLift(1)).toBe(DAWN_LIFT);
    expect(dawnLift(2)).toBe(DAWN_LIFT);
  });
});
