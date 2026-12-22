import type { CarInput } from './car.ts';
import type { Stick } from './steering.ts';

/**
 * Keyboard driving as data. `KEY_MAP` maps `KeyboardEvent.code` (the physical key, so WASD works
 * on any layout) to an action. The scene feeds key events into an `InputState` with `applyKey`
 * and reads `driveIntent` each frame; nothing here touches the DOM.
 */

export type DriveAction = 'forward' | 'back' | 'left' | 'right';

/** WASD and the arrow keys are both always on. */
export const KEY_MAP: Readonly<Record<string, DriveAction>> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};

/** Keys held right now. A set of codes, so holding W and ArrowUp then releasing one keeps driving. */
export interface InputState {
  held: Set<string>;
}

export function createInput(): InputState {
  return { held: new Set() };
}

export function createCarInput(): CarInput {
  return { throttle: 0, steer: 0 };
}

/** Records a key press or release. Returns true when the key is a driving key. */
export function applyKey(state: InputState, code: string, down: boolean): boolean {
  if (!(code in KEY_MAP)) return false;
  if (down) state.held.add(code);
  else state.held.delete(code);
  return true;
}

/** Releases every key, e.g. when the window loses focus and key-up events would be missed. */
export function clearInput(state: InputState): void {
  state.held.clear();
}

function isHeld(state: InputState, action: DriveAction): boolean {
  for (const code of state.held) if (KEY_MAP[code] === action) return true;
  return false;
}

/**
 * Writes what the driver asks for into `out` and returns it. While any driving key is held the
 * keys decide: `throttle = forward − back`, `steer = right − left`, so opposite keys cancel.
 * Otherwise the stick does: screen up (−z) accelerates and screen right steers right. The stick's
 * dead zone is already applied by `stickFromOffset`.
 */
export function driveIntent(state: InputState, stick: Stick, out: CarInput): CarInput {
  if (state.held.size > 0) {
    out.throttle = (isHeld(state, 'forward') ? 1 : 0) - (isHeld(state, 'back') ? 1 : 0);
    out.steer = (isHeld(state, 'right') ? 1 : 0) - (isHeld(state, 'left') ? 1 : 0);
    return out;
  }
  // `+ 0` turns −0 into 0, so a centered stick reads as exactly no input.
  out.throttle = -stick.z + 0;
  out.steer = stick.x + 0;
  return out;
}
