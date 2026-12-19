import { describe, expect, it } from 'vitest';
import {
  D3,
  SCALE,
  TOP_SPEED,
  WORK_CHORDS,
  LAP_CHORD,
  engineDrift,
  enginePitch,
  type EngineDrift,
  noteHz,
  tunnelNote,
  workPassed,
} from './sound';

function inScale(hz: number) {
  const n = Math.round(12 * Math.log2(hz / D3));
  expect(Math.abs(12 * Math.log2(hz / D3) - n)).toBeLessThan(1e-6);
  expect(SCALE as readonly number[]).toContain(((n % 12) + 12) % 12);
}

const at = (t: number) => engineDrift(t, {} as EngineDrift);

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
  });

  it('names the work passed between two positions', () => {
    expect(workPassed(0.25, 0.27)).toBe('tunnel');
    expect(workPassed(0.27, 0.28)).toBeNull();
  });

  it('lets a held engine note wander gently: a few cents, slowly, never repeating soon', () => {
    let pitchSeen = 0;
    let prev = at(0);
    for (let t = 0; t <= 120; t += 0.05) {
      const d = at(t);
      expect(Math.abs(1200 * Math.log2(d.pitch))).toBeLessThanOrEqual(6 + 1e-9);
      expect(Math.abs(d.filter - 1)).toBeLessThanOrEqual(0.12 + 1e-9);
      expect(Math.abs(d.level - 1)).toBeLessThanOrEqual(0.08 + 1e-9);
      // Slow: no part moves more than a cent, or 1 % of filter or level, in a twentieth of a second.
      expect(Math.abs(1200 * Math.log2(d.pitch / prev.pitch))).toBeLessThan(1);
      expect(Math.abs(d.filter - prev.filter)).toBeLessThan(0.01);
      expect(Math.abs(d.level - prev.level)).toBeLessThan(0.01);
      pitchSeen = Math.max(pitchSeen, Math.abs(1200 * Math.log2(d.pitch)));
      prev = d;
    }
    // It really moves, and the pattern of the first ten seconds does not come back a minute on.
    expect(pitchSeen).toBeGreaterThan(3);
    expect(
      Math.abs(at(5).filter - at(65).filter) + Math.abs(at(5).pitch - at(65).pitch),
    ).toBeGreaterThan(0.01);
  });
});
