import { describe, expect, it } from 'vitest';
import { YEAR_MARKS } from './layout.ts';
import { MARK_ALONG, WORKS, WORK_ALONG, pulseAt, roleLevel, workLevel } from './works.ts';

describe('workLevel', () => {
  it('is 0.45 before anything and 1 after a lap with all seven roles opened', () => {
    expect(workLevel(0, 0)).toBeCloseTo(0.45, 10);
    expect(workLevel(1, 7)).toBeCloseTo(1, 10);
  });
  it('rises with the lap and with each role, and a second lap adds nothing', () => {
    expect(workLevel(1, 0)).toBeCloseTo(0.7, 10);
    expect(workLevel(0, 7)).toBeCloseTo(0.75, 10);
    expect(workLevel(0, 3)).toBeGreaterThan(workLevel(0, 2));
    expect(workLevel(5, 7)).toBe(workLevel(1, 7));
  });
});

describe('roleLevel', () => {
  it('is full for an opened role and the work level otherwise', () => {
    expect(roleLevel(true, 0.45)).toBe(1);
    expect(roleLevel(false, 0.45)).toBe(0.45);
  });
});

const peak = (along: number) => along * WORKS.pulse.spread + WORKS.pulse.hold / 2;

describe('pulseAt', () => {
  const alongs = [...Object.values(WORK_ALONG), ...MARK_ALONG];
  it('uses the year marks of the layout', () => {
    expect(MARK_ALONG).toBe(YEAR_MARKS.from);
  });
  it('is zero before it arrives and at its two ends', () => {
    for (const along of alongs) {
      const at = along * WORKS.pulse.spread;
      expect(pulseAt(at - 0.01, along, false)).toBe(0);
      expect(pulseAt(at, along, false)).toBe(0);
      expect(pulseAt(at + WORKS.pulse.hold, along, false)).toBeCloseTo(0, 10);
      expect(pulseAt(at + WORKS.pulse.hold / 2, along, false)).toBeCloseTo(WORKS.pulse.gain, 10);
    }
  });
  it('is eased over 0.15 s in and out', () => {
    const at = 0.1 * WORKS.pulse.spread;
    const half = pulseAt(at + 0.075, 0.1, false);
    expect(half).toBeCloseTo(WORKS.pulse.gain / 2, 10);
    expect(pulseAt(at + 0.15, 0.1, false)).toBeCloseTo(WORKS.pulse.gain, 10);
    expect(pulseAt(at + 0.5 - 0.075, 0.1, false)).toBeCloseTo(WORKS.pulse.gain / 2, 10);
  });
  it('follows the lap: a work further along peaks later', () => {
    const order = Object.entries(WORK_ALONG).toSorted((a, b) => a[1] - b[1]);
    for (let i = 1; i < order.length; i++) {
      expect(peak(order[i]![1])).toBeGreaterThan(peak(order[i - 1]![1]));
    }
    expect(order.map(([name]) => name)).toEqual([
      'tunnel',
      'monogram',
      'field',
      'fins',
      'tower',
      'gate',
    ]);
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
