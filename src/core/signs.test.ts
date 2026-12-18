import { describe, expect, it } from 'vitest';
import { SIGN_TEXT, boardSkills, fitLabel, packCells, wallLines } from './signs.ts';

describe('fitLabel', () => {
  it('shrinks long text to the width', () => {
    const size = fitLabel(800, 400, 72);
    // At that size the text is the allowed share of the box wide.
    expect((800 * size) / SIGN_TEXT.measureAt).toBeCloseTo(400 * SIGN_TEXT.fill);
    expect(size).toBeLessThan(fitLabel(50, 400, 72));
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

  it('leaves off from the end the names that do not fit the last line', () => {
    const lines = wallLines(['aaaaaa', 'bbbbbb', 'cccccc', 'dddddd'], 6, 2, 2);
    expect(lines.flat().map((n) => n.name)).toEqual(['aaaaaa', 'bbbbbb']);
  });
});
