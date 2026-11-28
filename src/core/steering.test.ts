import { describe, expect, it } from 'vitest';
import {
  clampKnob,
  createFloatingStick,
  createStick,
  floatCancel,
  floatMove,
  floatPress,
  floatRelease,
  STICK,
  TAP_MAX_PX,
  stickFromOffset,
} from './steering.ts';

const P = STICK;

describe('stickFromOffset', () => {
  it('is zero inside the dead zone', () => {
    const s = stickFromOffset(P.stickRadius * P.stickDeadZone * 0.5, 0, P, createStick());
    expect(s).toEqual({ x: 0, z: 0 });
  });

  it('maps screen right to +x and screen up to -z, full at the radius and capped', () => {
    const right = stickFromOffset(P.stickRadius, 0, P, createStick());
    expect(right.x).toBeCloseTo(1);
    expect(right.z).toBeCloseTo(0);
    const up = stickFromOffset(0, -P.stickRadius * 3, P, createStick());
    expect(up.x).toBeCloseTo(0);
    expect(up.z).toBeCloseTo(-1);
  });

  it('rises smoothly from the dead zone edge', () => {
    const half = stickFromOffset(P.stickRadius * ((1 + P.stickDeadZone) / 2), 0, P, createStick());
    expect(half.x).toBeCloseTo(0.5);
  });
});

describe('clampKnob', () => {
  it('keeps the knob inside the ring', () => {
    expect(clampKnob(30, 40, 100, createStick())).toEqual({ x: 30, z: 40 });
    const k = clampKnob(300, 400, 100, createStick());
    expect(Math.hypot(k.x, k.z)).toBeCloseTo(100);
  });
});

describe('floating stick', () => {
  it('stays a candidate (a tap) until the finger drifts past the tap threshold', () => {
    const s = createFloatingStick();
    const out = createStick();
    floatPress(s, 1, 100, 300, 1, out);
    expect(floatMove(s, 1, 100 + TAP_MAX_PX, 300, P, out)).toBe(false);
    expect(out).toEqual({ x: 0, z: 0 });
    expect(floatMove(s, 1, 100 + TAP_MAX_PX + 1, 300, P, out)).toBe(true);
    expect(s).toMatchObject({ ox: 100, oy: 300, engaged: true });
    expect(out.x).toBeGreaterThan(0);
  });

  it('deflects from where the thumb landed, like the fixed stick', () => {
    const s = createFloatingStick();
    const out = createStick();
    const fixed = createStick();
    floatPress(s, 1, 50, 50, 1, out);
    floatMove(s, 1, 50 + 30, 50 - 40, P, out);
    stickFromOffset(30, -40, P, fixed);
    expect(out).toEqual(fixed);
    // Back inside the dead zone it stays engaged but gives no deflection.
    expect(floatMove(s, 1, 51, 50, P, out)).toBe(true);
    expect(out).toEqual({ x: 0, z: 0 });
  });

  it('follows only the first finger and ends on its release', () => {
    const s = createFloatingStick();
    const out = createStick();
    floatPress(s, 1, 0, 0, 1, out);
    floatMove(s, 2, 80, 0, P, out);
    expect(s.engaged).toBe(false);
    floatMove(s, 1, 80, 0, P, out);
    expect(floatRelease(s, 2, out)).toBe(false);
    expect(out.x).toBeCloseTo(1, 10);
    expect(floatRelease(s, 1, out)).toBe(true);
    expect(s).toMatchObject({ pointer: null, engaged: false });
    expect(out).toEqual({ x: 0, z: 0 });
  });

  it('cancels when a second finger lands (a pinch)', () => {
    const s = createFloatingStick();
    const out = createStick();
    floatPress(s, 1, 0, 0, 1, out);
    floatMove(s, 1, 0, 60, P, out);
    expect(floatPress(s, 2, 100, 100, 2, out)).toBe(true);
    expect(out).toEqual({ x: 0, z: 0 });
    expect(floatMove(s, 1, 0, 90, P, out)).toBe(false);
    expect(floatCancel(s, out)).toBe(false);
  });
});
