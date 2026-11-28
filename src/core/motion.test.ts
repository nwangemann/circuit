import { describe, expect, it } from 'vitest';
import { FLAG, RING_PULSE, flagWave, ringPulse } from './motion.ts';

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

  it('repeats at its own rate, and holds still under reduced motion', () => {
    expect(flagWave(0.8, 0.3, false)).toBeCloseTo(flagWave(0.8, 0.3 + 1 / FLAG.hertz, false), 9);
    expect(flagWave(0.8, 0.3, true)).toBe(0);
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

  it('is steady at full brightness under reduced motion', () => {
    expect(ringPulse(0.7, true)).toBe(1);
  });
});
