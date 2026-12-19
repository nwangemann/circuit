import { describe, expect, it } from 'vitest';
import { RAIN, ringAt } from './rain.ts';

describe('ringAt', () => {
  it('starts as a point at full strength and is gone at the end of its life', () => {
    expect(ringAt(0)).toEqual({ radius: 0, strength: 1 });
    expect(ringAt(RAIN.rings.life).strength).toBe(0);
  });
});
