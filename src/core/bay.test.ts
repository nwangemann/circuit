import { describe, expect, it } from 'vitest';
import { BAY, bayBoxes, bayStrips } from './bay.ts';
import { BAY_COUNT, PLACE_BOXES, SOLIDS, bayPlacement } from './layout.ts';
import { PALETTE } from './palette.ts';

describe('a project bay', () => {
  it('is open at the front: nothing tall stands across +Z', () => {
    for (const b of bayBoxes()) {
      // The floor slab reaches the front too; it is a few centimetres thick.
      const tall = b.size[1] > 0.1;
      const acrossFront = tall && b.at[2] + b.size[2] / 2 > BAY.depth / 2 - 0.01 && b.size[0] > 1;
      if (acrossFront) expect(b.at[1] - b.size[1] / 2, b.colour).toBeGreaterThanOrEqual(BAY.height);
    }
  });

  it('uses palette colours only', () => {
    for (const b of [...bayBoxes(), ...bayStrips()]) {
      expect(PALETTE[b.colour]).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('stands on its collider, with its front well clear of the parked car', () => {
    for (let i = 0; i < BAY_COUNT; i++) {
      const [x, , z] = bayPlacement(i).position;
      const c = SOLIDS.bays[i]!;
      expect(Math.hypot(c.x - x, c.z - z)).toBeLessThan(1);
      const box = PLACE_BOXES[2 + i]!;
      // The car is 3.6 m long: from the bay's front to the box's middle leaves it room.
      expect(Math.hypot(box.x - x, box.z - z) - BAY.depth / 2).toBeGreaterThan(3.6);
    }
  });
});
