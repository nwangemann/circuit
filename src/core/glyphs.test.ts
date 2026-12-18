import { describe, expect, it } from 'vitest';
import { PROFILE } from '../content/resume.ts';
import {
  GLYPHS,
  GLYPH_COLS,
  GLYPH_ROWS,
  SWEEP,
  signCubes,
  signHeight,
  signLines,
  sweepCentre,
} from './glyphs.ts';
import { SIGN } from './layout.ts';

const LINES = signLines(PROFILE.name);

describe('GLYPHS', () => {
  it('has a glyph for every character of the name', () => {
    for (const c of PROFILE.name.toUpperCase()) expect(GLYPHS[c]).toBeDefined();
  });
});

describe('signLines', () => {
  it('puts the first word on top and the rest below', () => {
    expect(signLines('Ada Lovelace')).toEqual(['ADA', 'LOVELACE']);
    expect(signLines('Ada')).toEqual(['ADA']);
    expect(signLines('Ada King Lovelace')).toEqual(['ADA', 'KING LOVELACE']);
  });
});

describe('signCubes', () => {
  const cubes = signCubes(LINES);
  const n = cubes.length / 3;

  it('centres each line on the sign', () => {
    for (const [li, line] of LINES.entries()) {
      const top = (LINES.length - li) * (GLYPH_ROWS + SIGN.lineGap) * SIGN.pitch;
      const xs: number[] = [];
      for (let i = 0; i < n; i++) {
        const y = cubes[i * 3 + 1]!;
        if (y < top && y > top - (GLYPH_ROWS + SIGN.lineGap) * SIGN.pitch) xs.push(cubes[i * 3]!);
      }
      expect(xs.length).toBeGreaterThan(0);
      const cols = line.length * GLYPH_COLS + (line.length - 1) * SIGN.letterGap;
      expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(0, 4);
      expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo((cols - 1) * SIGN.pitch, 4);
    }
  });

  it('stands on its base, with the first line on top', () => {
    const ys = Array.from({ length: n }, (_, i) => cubes[i * 3 + 1]!);
    expect(Math.min(...ys)).toBeCloseTo(SIGN.cube / 2, 5);
    expect(Math.max(...ys) + SIGN.cube / 2).toBeCloseTo(signHeight(LINES), 5);
    // The top-left cube of the first line's N is lit; the same place on the second line's W is too.
    expect(Math.max(...ys)).toBeGreaterThan((GLYPH_ROWS + SIGN.lineGap) * SIGN.pitch);
  });

  it('refuses a character it has no glyph for', () => {
    expect(() => signCubes(['A!'])).toThrow();
  });
});
describe('the sweep', () => {
  it('crosses the sign left to right in 5 s, then rests 2 s', () => {
    expect(sweepCentre(0)).toBeCloseTo(-SWEEP.width, 6);
    expect(sweepCentre(SWEEP.travel / 2)).toBeCloseTo(0.5, 6);
    expect(sweepCentre(SWEEP.travel + 0.5)).toBeNull();
    expect(sweepCentre(SWEEP.travel + SWEEP.rest)).toBeCloseTo(-SWEEP.width, 6);
  });
});
