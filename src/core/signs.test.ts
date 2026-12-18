import { describe, expect, it } from 'vitest';
import {
  SIGN_TEXT,
  boardSkills,
  cellUv,
  fitLabel,
  packCells,
  powerOfTwo,
  wallLines,
} from './signs.ts';

describe('fitLabel', () => {
  it('is as large as the height allows for short text', () => {
    expect(fitLabel(50, 400, 72)).toBeCloseTo((72 * SIGN_TEXT.fill) / 0.72);
  });

  it('shrinks long text to the width', () => {
    const size = fitLabel(800, 400, 72);
    // At that size the text is the allowed share of the box wide.
    expect((800 * size) / SIGN_TEXT.measureAt).toBeCloseTo(400 * SIGN_TEXT.fill);
    expect(size).toBeLessThan(fitLabel(50, 400, 72));
  });

  it('copes with text of no width', () => {
    expect(Number.isFinite(fitLabel(0, 400, 72))).toBe(true);
  });
});

describe('packCells', () => {
  const sizes = Array.from({ length: 7 }, () => ({ width: 300, height: 80 }));

  it('fills rows left to right and wraps, keeping every cell inside and apart', () => {
    const { cells, height } = packCells(sizes, 1024, 2);
    expect(cells).toHaveLength(7);
    // Three to a row at 300 px in 1024.
    expect(cells[3]!.y).toBeGreaterThan(cells[0]!.y);
    expect(cells[3]!.x).toBe(cells[0]!.x);
    for (const c of cells) {
      expect(c.x).toBeGreaterThanOrEqual(2);
      expect(c.x + c.width).toBeLessThanOrEqual(1024 - 2);
      expect(c.y + c.height).toBeLessThanOrEqual(height - 2);
    }
    for (const a of cells) {
      for (const b of cells) {
        if (a === b) continue;
        const apart =
          a.x + a.width + 2 <= b.x ||
          b.x + b.width + 2 <= a.x ||
          a.y + a.height + 2 <= b.y ||
          b.y + b.height + 2 <= a.y;
        expect(apart).toBe(true);
      }
    }
  });

  it('gives a row the height of its tallest cell', () => {
    const { cells } = packCells(
      [
        { width: 600, height: 40 },
        { width: 300, height: 90 },
        { width: 600, height: 40 },
      ],
      1024,
      2,
    );
    expect(cells[2]!.y).toBe(2 + 90 + 2);
  });

  it('refuses a cell wider than the atlas', () => {
    expect(() => packCells([{ width: 2000, height: 10 }], 1024)).toThrow();
  });
});

describe('cellUv and powerOfTwo', () => {
  it('turns pixels into texture coordinates with v upward', () => {
    expect(cellUv({ x: 0, y: 0, width: 512, height: 256 }, 1024, 512)).toEqual({
      u0: 0,
      u1: 0.5,
      v0: 0.5,
      v1: 1,
    });
  });

  it('rounds up to a power of two', () => {
    expect([1, 2, 3, 300, 512, 513].map(powerOfTwo)).toEqual([1, 2, 4, 512, 512, 1024]);
  });
});

describe('boardSkills', () => {
  it('chooses the first skill of each group, then the rest in order, with no repeats', () => {
    const groups = [{ skills: ['a', 'b', 'c'] }, { skills: ['d', 'a'] }, { skills: [] }];
    expect(boardSkills(groups, 12)).toEqual(['a', 'd', 'b', 'c']);
    expect(boardSkills(groups, 2)).toEqual(['a', 'd']);
  });
});

describe('wallLines', () => {
  it('sets names left to right, wraps at the width, and centres each line', () => {
    const lines = wallLines(['aaaa', 'bbbb', 'cccccc', 'dd'], 12, 2, 5);
    expect(lines.map((l) => l.map((n) => n.name))).toEqual([
      ['aaaa', 'bbbb'],
      ['cccccc', 'dd'],
    ]);
    // 4 + 2 + 4 = 10 letters of 12: one letter each side.
    expect(lines[0]!.map((n) => n.column)).toEqual([1, 7]);
    expect(lines[1]![0]!.column).toBeCloseTo((12 - 10) / 2, 9);
  });

  it('leaves out a name longer than a line, and keeps the order of the rest', () => {
    const lines = wallLines(['aa', 'x'.repeat(13), 'bb'], 12, 2, 5);
    expect(lines.flat().map((n) => n.name)).toEqual(['aa', 'bb']);
  });

  it('leaves off from the end the names that do not fit the last line', () => {
    const lines = wallLines(['aaaaaa', 'bbbbbb', 'cccccc', 'dddddd'], 6, 2, 2);
    expect(lines.flat().map((n) => n.name)).toEqual(['aaaaaa', 'bbbbbb']);
  });

  it('gives nothing for no names', () => {
    expect(wallLines([], 12, 2, 5)).toEqual([]);
  });
});
