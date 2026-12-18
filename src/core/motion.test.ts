import { describe, expect, it } from 'vitest';
import {
  FLAG,
  REAR_BREATH,
  RING_PULSE,
  TWINKLE,
  flagWave,
  flashLevel,
  rearBreath,
  ringPulse,
} from './motion.ts';

describe('flagWave', () => {
  it('holds the flag still at the staff and swings the free end the most', () => {
    let widest = 0;
    for (let t = 0; t < 2; t += 0.01) {
      expect(flagWave(0, t, false)).toBeCloseTo(0, 12);
      expect(Math.abs(flagWave(0.5, t, false))).toBeLessThanOrEqual(FLAG.swing / 2 + 1e-9);
      widest = Math.max(widest, Math.abs(flagWave(1, t, false)));
    }
    expect(widest).toBeCloseTo(FLAG.swing, 2);
  });
});

describe('ringPulse', () => {
  it('goes between its low level and full brightness once a period', () => {
    let low = Infinity;
    let high = -Infinity;
    for (let t = 0; t < RING_PULSE.period; t += 0.01) {
      const v = ringPulse(t, false);
      low = Math.min(low, v);
      high = Math.max(high, v);
    }
    expect(low).toBeCloseTo(RING_PULSE.low, 2);
    expect(high).toBeCloseTo(1, 2);
    expect(ringPulse(0.4, false)).toBeCloseTo(ringPulse(0.4 + RING_PULSE.period, false), 9);
  });
});

describe('flashLevel', () => {
  it('is dark but for one short flash each period, which reaches full brightness', () => {
    let lit = 0;
    let high = 0;
    const step = 0.001;
    for (let t = 0; t < TWINKLE.period; t += step) {
      const v = flashLevel(t, 0.37, false);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      if (v > 0) lit += step;
      high = Math.max(high, v);
    }
    expect(lit).toBeCloseTo(TWINKLE.flash, 2);
    expect(high).toBeCloseTo(1, 2);
  });
});

describe('rearBreath', () => {
  it('goes from its low level to its high one and back each period, always below braking', () => {
    let low = Infinity;
    let high = -Infinity;
    for (let t = 0; t < REAR_BREATH.period; t += 0.01) {
      const v = rearBreath(t, false);
      low = Math.min(low, v);
      high = Math.max(high, v);
    }
    expect(low).toBeCloseTo(REAR_BREATH.low, 3);
    expect(high).toBeCloseTo(REAR_BREATH.high, 3);
    expect(high).toBeLessThan(1);
    expect(rearBreath(0.9, false)).toBeCloseTo(rearBreath(0.9 + REAR_BREATH.period, false), 9);
  });
});
