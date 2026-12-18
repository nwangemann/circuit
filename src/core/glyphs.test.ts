import { describe, expect, it } from 'vitest';
import { PROFILE } from '../content/resume.ts';
import {
  GLYPHS,
  GLYPH_COLS,
  GLYPH_ROWS,
  SWEEP,
  cubeBrightness,
  letterCentres,
  signCubes,
  signHeight,
  signLines,
  signWidth,
  sweepAt,
  sweepCentre,
} from './glyphs.ts';
import { SIGN } from './layout.ts';

const LINES = signLines(PROFILE.name);

describe('GLYPHS', () => {
  it('has A to Z, each seven rows of five', () => {
    for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      const g = GLYPHS[c]!;
      expect(g).toHaveLength(GLYPH_ROWS);
      for (const row of g) expect(row).toMatch(/^[.#]{5}$/);
      expect(g.join('')).toContain('#');
    }
  });

  it('has the digits 0 to 9, each seven rows of five and no two alike', () => {
    const seen = new Set<string>();
    for (const c of '0123456789') {
      const g = GLYPHS[c]!;
      expect(g).toHaveLength(GLYPH_ROWS);
      for (const row of g) expect(row).toMatch(/^[.#]{5}$/);
      seen.add(g.join(''));
    }
    expect(seen.size).toBe(10);
    // A digit is never drawn as the letter it could be mistaken for.
    expect(GLYPHS['0']).not.toEqual(GLYPHS.O);
    expect(GLYPHS['1']).not.toEqual(GLYPHS.I);
    expect(GLYPHS['5']).not.toEqual(GLYPHS.S);
    expect(GLYPHS['8']).not.toEqual(GLYPHS.B);
  });

  it("lays a year out as one line about 20.6 m wide at the sign's size", () => {
    expect(signWidth(['2024'])).toBeCloseTo(20.6, 5);
    expect(signCubes(['2024']).length % 3).toBe(0);
  });

  it('has a glyph for every character of the name', () => {
    for (const c of PROFILE.name.toUpperCase()) expect(GLYPHS[c]).toBeDefined();
  });

  it('draws the letters the name needs as specified', () => {
    expect(GLYPHS.N).toEqual(['#...#', '##..#', '#.#.#', '#.#.#', '#..##', '#...#', '#...#']);
    expect(GLYPHS.W).toEqual(['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#']);
    expect(GLYPHS.G).toEqual(['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.']);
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

  it('makes about 258 cubes for the name', () => {
    expect(Math.abs(n - 258)).toBeLessThanOrEqual(20);
  });

  it('is about 48.6 m wide at its widest line', () => {
    expect(Math.abs(signWidth(LINES) - 48.6)).toBeLessThanOrEqual(1);
    const xs = Array.from({ length: n }, (_, i) => cubes[i * 3]!);
    expect(Math.max(...xs) - Math.min(...xs) + SIGN.cube).toBeCloseTo(signWidth(LINES), 4);
  });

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

  it('gives u from 0 at the left edge to 1 at the right', () => {
    const us = Array.from({ length: n }, (_, i) => cubes[i * 3 + 2]!);
    expect(Math.min(...us)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...us)).toBeLessThanOrEqual(1);
    expect(Math.min(...us)).toBeLessThan(0.02);
    expect(Math.max(...us)).toBeGreaterThan(0.98);
  });

  it('refuses a character it has no glyph for', () => {
    expect(() => signCubes(['A!'])).toThrow();
  });
});

describe('letterCentres', () => {
  it('is symmetric about the middle', () => {
    const xs = letterCentres(LINES[1]!);
    expect(xs).toHaveLength(LINES[1]!.length);
    expect(xs[0]! + xs.at(-1)!).toBeCloseTo(0, 6);
  });
});

describe('the sweep', () => {
  it('crosses the sign left to right in 5 s, then rests 2 s', () => {
    expect(sweepCentre(0)).toBeCloseTo(-SWEEP.width, 6);
    expect(sweepCentre(SWEEP.travel / 2)).toBeCloseTo(0.5, 6);
    expect(sweepCentre(SWEEP.travel + 0.5)).toBeNull();
    expect(sweepCentre(SWEEP.travel + SWEEP.rest)).toBeCloseTo(-SWEEP.width, 6);
  });

  it('is a soft bump of width 0.18 in u', () => {
    expect(sweepAt(0.5, 0.5)).toBe(1);
    expect(sweepAt(0.5 + SWEEP.width, 0.5)).toBe(0);
    expect(sweepAt(0.5 + SWEEP.width / 2, 0.5)).toBeCloseTo(0.5, 6);
    expect(sweepAt(0.5, null)).toBe(0);
  });

  it('lights a cube from 0.72 to 1', () => {
    expect(cubeBrightness(0)).toBeCloseTo(0.72, 6);
    expect(cubeBrightness(1)).toBeCloseTo(1, 6);
  });
});
