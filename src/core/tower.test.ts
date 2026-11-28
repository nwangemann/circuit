import { describe, expect, it } from 'vitest';
import { SOLIDS } from './layout.ts';
import { AERIAL_BLINK, TOWER_PARTS, TOWER_ROOF_Y, aerialLit } from './tower.ts';

describe('the control tower', () => {
  it('stands its base inside its collider and its cabin on top of the shaft', () => {
    expect(TOWER_PARTS.base.radius).toBeLessThanOrEqual(SOLIDS.tower.r);
    const cabinFloor = TOWER_PARTS.cabin.y - TOWER_PARTS.cabin.height / 2;
    expect(cabinFloor).toBeCloseTo(TOWER_PARTS.base.height + TOWER_PARTS.shaft.height - 0.4, 0);
    expect(TOWER_PARTS.ring.y).toBeLessThan(cabinFloor);
    expect(TOWER_ROOF_Y).toBeCloseTo(12.4);
  });

  it('stands the board clear of the base, east of the tower', () => {
    expect(TOWER_PARTS.board.east - TOWER_PARTS.board.depth).toBeGreaterThan(SOLIDS.tower.r);
  });

  it('blinks the aerial lamp briefly every two seconds, and holds it under reduced motion', () => {
    expect(aerialLit(0.1, false)).toBe(true);
    expect(aerialLit(AERIAL_BLINK.on + 0.1, false)).toBe(false);
    expect(aerialLit(AERIAL_BLINK.period + 0.1, false)).toBe(true);
    expect(aerialLit(-0.1, false)).toBe(false);
    expect(aerialLit(1, true)).toBe(true);
  });
});
