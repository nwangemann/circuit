import { describe, expect, it } from 'vitest';
import {
  D3,
  SCALE,
  TOP_SPEED,
  WORK_CHORDS,
  LAP_CHORD,
  engineCycle,
  enginePitch,
  type EngineCycle,
  noteHz,
  whistleHz,
  whoopHz,
  tunnelNote,
  workPassed,
} from './sound';

function inScale(hz: number) {
  const n = Math.round(12 * Math.log2(hz / D3));
  expect(Math.abs(12 * Math.log2(hz / D3) - n)).toBeLessThan(1e-6);
  expect(SCALE as readonly number[]).toContain(((n % 12) + 12) % 12);
}

/** A frequency ratio in cents. */
const cents = (r: number) => 1200 * Math.log2(r);

const at = (t: number, speed = TOP_SPEED) => engineCycle(t, speed, {} as EngineCycle);

describe('sound', () => {
  it('raises the engine with speed, 55 Hz at rest and 220 Hz at top speed', () => {
    expect(enginePitch(0)).toBeCloseTo(55);
    expect(enginePitch(TOP_SPEED)).toBeCloseTo(220);
    expect(enginePitch(20)).toBeGreaterThan(enginePitch(10));
  });

  it('plays only notes of the scale', () => {
    for (let f = 0; f < 26; f++) inScale(tunnelNote(f));
    for (const steps of [...Object.values(WORK_CHORDS), LAP_CHORD]) {
      for (const s of steps) inScale(noteHz(s));
    }
    for (const hz of [...whoopHz(false), ...whoopHz(true), whistleHz(0)]) inScale(hz);
  });

  it('names the work passed between two positions', () => {
    expect(workPassed(0.25, 0.27)).toBe('tunnel');
    expect(workPassed(0.27, 0.28)).toBeNull();
  });

  it('cycles a held engine audibly: gears that climb and change at uneven lengths, never a jump', () => {
    const changes: number[] = [];
    let prev = at(0);
    for (let t = 0.01; t <= 120; t += 0.01) {
      const c = at(t);
      // Climbs up to four semitones and falls back at each change; never a click of a step.
      expect(cents(c.pitch)).toBeGreaterThanOrEqual(-1e-9);
      expect(cents(c.pitch)).toBeLessThanOrEqual(400 + 1e-9);
      expect(Math.abs(cents(c.pitch / prev.pitch))).toBeLessThan(20);
      if (cents(prev.pitch) > 300 && cents(c.pitch) < cents(prev.pitch)) {
        if (changes.length === 0 || t - changes[changes.length - 1]! > 1) changes.push(t);
      }
      // The slow parts stay in their ranges: the tone sweeps less than an octave, no harsh peak.
      expect(Math.abs(Math.log2(c.filter))).toBeLessThanOrEqual(0.7 + 1e-9);
      expect(c.q).toBeLessThanOrEqual(4.5 + 1e-9);
      expect(c.sub).toBeGreaterThanOrEqual(0.1 - 1e-9);
      expect(c.level).toBeGreaterThanOrEqual(0.7 - 1e-9);
      prev = c;
    }
    // A change every 3 to 6 s, at lengths that differ.
    const gaps = changes.slice(1).map((t, k) => t - changes[k]!);
    expect(Math.min(...gaps)).toBeGreaterThan(3);
    expect(Math.max(...gaps)).toBeLessThan(6);
    expect(new Set(gaps.map((g) => g.toFixed(1))).size).toBeGreaterThan(3);
    // At rest the pitch holds still; only the tone moves.
    for (let t = 0; t < 10; t += 0.1) expect(at(t, 0).pitch).toBe(1);
  });
});
