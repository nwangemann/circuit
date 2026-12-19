import { describe, expect, it } from 'vitest';
import { CARDS, cardLit, face, picture } from './cards.ts';

describe('cards', () => {
  it('lights each character of NW in its own span, centred', () => {
    const pic = picture('NW');
    const cols: number[] = [];
    for (let s = 0; s < CARDS.perRow; s++) {
      if (Array.from({ length: CARDS.rows }, (_, r) => cardLit(pic, r, s)).some(Boolean))
        cols.push(s);
    }
    const width = 2 * 5 * CARDS.pixel + CARDS.gap * CARDS.pixel;
    const left = Math.floor((CARDS.perRow - width) / 2);
    const right = CARDS.perRow - left - width;
    expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
    const second = cols.filter((s) => s >= left && s < left + 5 * CARDS.pixel);
    const first = cols.filter((s) => s >= left + 6 * CARDS.pixel && s < left + width);
    expect(second.length).toBeGreaterThan(0);
    expect(first.length).toBeGreaterThan(0);
    expect(cols.length).toBe(first.length + second.length);
  });

  it('gives a digit a face', () => {
    expect(face('1').join('')).toContain('#');
  });
});
