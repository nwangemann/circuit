import { describe, expect, it } from 'vitest';
import { WORKS, WORK_ALONG, pulseAt, roleLevel, yearRoles, workLevel } from './works.ts';

describe('workLevel', () => {
  it('rises with the lap and with each role, and a second lap adds nothing', () => {
    expect(workLevel(1, 0)).toBeCloseTo(0.7, 10);
    expect(workLevel(0, 7)).toBeCloseTo(0.75, 10);
    expect(workLevel(0, 3)).toBeGreaterThan(workLevel(0, 2));
    expect(workLevel(5, 7)).toBe(workLevel(1, 7));
  });
});
describe('pulseAt', () => {
  const alongs = Object.values(WORK_ALONG);
  it('is zero before it arrives and at its two ends', () => {
    for (const along of alongs) {
      const at = along * WORKS.pulse.spread;
      expect(pulseAt(at - 0.01, along, false)).toBe(0);
      expect(pulseAt(at, along, false)).toBe(0);
      expect(pulseAt(at + WORKS.pulse.hold, along, false)).toBeCloseTo(0, 10);
      expect(pulseAt(at + WORKS.pulse.hold / 2, along, false)).toBeCloseTo(WORKS.pulse.gain, 10);
    }
  });
  it('never takes a work past 1.5 times its own colour, and is over by 3.2 s', () => {
    for (const along of [...alongs, 0, 1]) {
      for (let t = 0; t <= 5; t += 0.01) {
        for (const reduced of [false, true]) {
          const extra = pulseAt(t, along, reduced);
          expect(roleLevel(true, 1) + extra).toBeLessThanOrEqual(1.5 + 1e-9);
          expect(workLevel(1, 7) + extra).toBeLessThanOrEqual(1.5 + 1e-9);
          if (t >= WORKS.pulse.end) expect(extra).toBe(0);
        }
      }
    }
  });
  it('lights every work at once under reduced motion, for one second', () => {
    for (const along of [0.1, 0.5, 0.98]) {
      expect(pulseAt(0.5, along, true)).toBeCloseTo(WORKS.pulse.gain, 10);
      expect(pulseAt(0.15, along, true)).toBeCloseTo(WORKS.pulse.gain / 2, 10);
      expect(pulseAt(1, along, true)).toBe(0);
      expect(pulseAt(-1, along, true)).toBe(0);
    }
  });
});

describe('yearRoles', () => {
  it('gives each year the roles whose dates take it in, an open end counting to now', () => {
    const stops = [
      { start: '2012-09', end: '2020-04' },
      { start: '2020-05', end: '2021-10' },
      { start: '2024-01', end: null },
    ];
    expect(yearRoles(['2020', '2021', '2022', '2025'], stops, '2026')).toEqual([
      [0, 1],
      [1],
      [],
      [2],
    ]);
  });
});
