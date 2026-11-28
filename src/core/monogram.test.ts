import { describe, expect, it } from 'vitest';
import { MONOGRAM, fitFontSize, initials } from './monogram.ts';

describe('initials', () => {
  it('takes the first letter of each word', () => {
    expect(initials('Nathan Wangemann')).toBe('NW');
    expect(initials('Ada Mary Lovelace')).toBe('AML');
  });

  it('gives upper case whatever the name uses', () => {
    expect(initials('ada lovelace')).toBe('AL');
  });

  it('ignores spaces at the ends and runs of spaces', () => {
    expect(initials('  Ada   Lovelace ')).toBe('AL');
  });

  it('handles one word and an empty name', () => {
    expect(initials('Ada')).toBe('A');
    expect(initials('')).toBe('');
    expect(initials('   ')).toBe('');
  });

  it('keeps an accented first letter whole', () => {
    expect(initials('émile zola')).toBe('ÉZ');
  });
});

describe('fitFontSize', () => {
  it('scales the font so the text fills 70 % of the square', () => {
    // 100 px text 140 px wide is scaled to 0.7 · 256 = 179.2 px wide.
    const size = fitFontSize(140, 100, MONOGRAM.size);
    expect((140 * size) / 100).toBeCloseTo(MONOGRAM.size * MONOGRAM.fit, 6);
  });

  it('leaves the size alone for text with no width', () => {
    expect(fitFontSize(0, 100, 256)).toBe(100);
  });
});

describe('the design', () => {
  it('matches the favicon', () => {
    expect(MONOGRAM.corner).toBeCloseTo(7 / 32, 10);
    expect(MONOGRAM.fit).toBeCloseTo(0.7, 10);
  });
});
