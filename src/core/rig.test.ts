import { describe, expect, it } from 'vitest';
import type { Station } from './layout.ts';
import { createRig, rigSettled, snapRig, stepRig } from './rig.ts';

const a: Station = { position: [0, 2, 10], target: [0, 1, 0], focus: [0, 1, 0] };
const b: Station = { position: [12, 3, -16], target: [12, 2, -24], focus: [12, 2, -24] };
const at = (rig: ReturnType<typeof createRig>) => rig.position.map((s) => s.value);

describe('camera rig', () => {
  it('cuts to the first station instead of flying in from the origin', () => {
    const rig = createRig();
    stepRig(rig, a, 1 / 60);
    expect(at(rig)).toEqual([0, 2, 10]);
    expect(rigSettled(rig, a)).toBe(true);
  });

  it('travels to a new station and settles there without overshooting', () => {
    const rig = createRig();
    snapRig(rig, a);
    let maxX = 0;
    for (let i = 0; i < 60 * 4; i++) {
      stepRig(rig, b, 1 / 60);
      maxX = Math.max(maxX, rig.position[0].value);
    }
    expect(rigSettled(rig, b)).toBe(true);
    expect(maxX).toBeLessThanOrEqual(12 + 1e-6);
  });

  it('ends in the same place at 30 and 120 frames a second', () => {
    const slow = createRig();
    const fast = createRig();
    snapRig(slow, a);
    snapRig(fast, a);
    for (let i = 0; i < 30; i++) stepRig(slow, b, 1 / 30);
    for (let i = 0; i < 120; i++) stepRig(fast, b, 1 / 120);
    expect(slow.position[2].value).toBeCloseTo(fast.position[2].value, 3);
  });

  it('arcs upward in the middle of a long move and lands level', () => {
    const rig = createRig();
    snapRig(rig, a);
    expect(rig.lift).toBe(0);
    let peak = 0;
    for (let i = 0; i < 60 * 5; i++) {
      stepRig(rig, b, 1 / 60);
      expect(rig.lift).toBeGreaterThanOrEqual(0);
      peak = Math.max(peak, rig.lift);
    }
    expect(peak).toBeGreaterThan(1.5);
    expect(peak).toBeLessThanOrEqual(3.5);
    expect(rig.lift).toBeLessThan(0.01);
  });
});
