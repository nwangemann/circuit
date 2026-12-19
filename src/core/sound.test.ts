import { describe, expect, it } from 'vitest';
import {
  D3,
  SCALE,
  TOP_SPEED,
  WORK_CHORDS,
  LAP_CHORD,
  enginePitch,
  noteHz,
  tunnelNote,
  workPassed,
} from './sound';

function inScale(hz: number) {
  const n = Math.round(12 * Math.log2(hz / D3));
  expect(Math.abs(12 * Math.log2(hz / D3) - n)).toBeLessThan(1e-6);
  expect(SCALE as readonly number[]).toContain(((n % 12) + 12) % 12);
}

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
});
