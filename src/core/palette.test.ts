import { describe, expect, it } from 'vitest';
import { PALETTE, contrast } from './palette.ts';

describe('palette', () => {
  it('holds only #rrggbb colours', () => {
    for (const hex of Object.values(PALETTE)) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('keeps interface text readable on panels (WCAG AA, 4.5:1)', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
    for (const key of ['text', 'textMuted', 'accent'] as const) {
      expect(contrast(PALETTE[key], PALETTE.panel)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
