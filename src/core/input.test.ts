import { describe, expect, it } from 'vitest';
import { applyKey, clearInput, createCarInput, createInput, driveIntent } from './input.ts';
import { createStick, type Stick } from './steering.ts';

function intentFor(codes: string[], stick: Stick = createStick()) {
  const s = createInput();
  for (const c of codes) applyKey(s, c, true);
  return driveIntent(s, stick, createCarInput());
}

describe('input', () => {
  it('accelerates on W, brakes on S and steers right on D', () => {
    expect(intentFor(['KeyW'])).toEqual({ throttle: 1, steer: 0 });
    expect(intentFor(['ArrowDown'])).toEqual({ throttle: -1, steer: 0 });
    expect(intentFor(['KeyD'])).toEqual({ throttle: 0, steer: 1 });
    expect(intentFor(['ArrowLeft', 'KeyW'])).toEqual({ throttle: 1, steer: -1 });
  });

  it('cancels W and S, and A and D, held together', () => {
    expect(intentFor(['KeyW', 'KeyS'])).toEqual({ throttle: 0, steer: 0 });
    expect(intentFor(['KeyA', 'ArrowRight'])).toEqual({ throttle: 0, steer: 0 });
  });

  it('drives from the stick when no key is held: up accelerates, right steers right', () => {
    expect(intentFor([], { x: 0.5, z: -0.75 })).toEqual({ throttle: 0.75, steer: 0.5 });
    expect(intentFor([], { x: -1, z: 1 })).toEqual({ throttle: -1, steer: -1 });
    expect(intentFor([])).toEqual({ throttle: 0, steer: 0 });
  });

  it('lets the keys beat the stick, even keys that cancel', () => {
    const stick = { x: 1, z: -1 };
    expect(intentFor(['KeyS'], stick)).toEqual({ throttle: -1, steer: 0 });
    expect(intentFor(['KeyW', 'KeyS'], stick)).toEqual({ throttle: 0, steer: 0 });
  });

  it('clears every held key when the window is released', () => {
    const s = createInput();
    applyKey(s, 'KeyW', true);
    applyKey(s, 'KeyD', true);
    clearInput(s);
    expect(s.held.size).toBe(0);
    expect(driveIntent(s, createStick(), createCarInput())).toEqual({ throttle: 0, steer: 0 });
    // With the keys gone, the stick drives again.
    expect(driveIntent(s, { x: 0.25, z: 0 }, createCarInput())).toEqual({
      throttle: 0,
      steer: 0.25,
    });
  });
});
