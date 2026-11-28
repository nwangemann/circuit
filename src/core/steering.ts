/**
 * The touch stick, as pure maths. A thumb on the scene becomes a floating stick centred where it
 * landed; its offset becomes a `Stick`, an analog deflection whose length is 0 to 1, and
 * `driveIntent` (`core/input.ts`) turns that into throttle and steering. The keyboard always wins.
 */

/** The stick's travel from centre to full deflection, px, and the dead zone as a fraction of it. */
export interface SteeringParams {
  stickRadius: number;
  stickDeadZone: number;
}

export const STICK: SteeringParams = {
  stickRadius: 48,
  stickDeadZone: 0.12,
};

/** Stick deflection, length 0–1: `x` is screen right, `z` is screen down (so up is −z). */
export interface Stick {
  x: number;
  z: number;
}

export function createStick(): Stick {
  return { x: 0, z: 0 };
}

/**
 * Joystick deflection from the knob's screen offset (`dx` right, `dy` down, px). Writes into
 * `out`: length 0 inside the dead zone, rising linearly to 1 at `stickRadius`, capped there.
 */
export function stickFromOffset(dx: number, dy: number, p: SteeringParams, out: Stick): Stick {
  const r = Math.max(1, p.stickRadius);
  const len = Math.hypot(dx, dy) / r;
  const dead = Math.min(0.99, Math.max(0, p.stickDeadZone));
  if (len <= dead) {
    out.x = 0;
    out.z = 0;
    return out;
  }
  const mag = Math.min(1, (len - dead) / (1 - dead));
  out.x = (dx / r / len) * mag;
  out.z = (dy / r / len) * mag;
  return out;
}

/** Knob offset in px for drawing, clamped to the joystick's radius. Writes into `out`. */
export function clampKnob(dx: number, dy: number, radius: number, out: Stick): Stick {
  const len = Math.hypot(dx, dy);
  const k = len > radius && len > 0 ? radius / len : 1;
  out.x = dx * k;
  out.z = dy * k;
  return out;
}

/** Largest drift, px, that still counts as a tap rather than a drag. */
export const TAP_MAX_PX = 10;

/**
 * A floating joystick: on phones the stick appears where the thumb lands instead of in a fixed
 * place. A touch on the scene is first only a candidate; it becomes a stick, centred on where it
 * landed, once it drifts past the tap threshold (`TAP_MAX_PX`), so a short still touch stays a
 * tap. A second finger is a pinch and cancels it. Deflection uses `stickFromOffset`.
 */
export interface FloatingStick {
  /** The finger being followed, or null. */
  pointer: number | null;
  /** Where it landed, px; the stick's centre once engaged. */
  ox: number;
  oy: number;
  /** True once the finger has drifted far enough to be a stick rather than a tap. */
  engaged: boolean;
}

export function createFloatingStick(): FloatingStick {
  return { pointer: null, ox: 0, oy: 0, engaged: false };
}

/**
 * A finger goes down at (x, y); `fingers` counts the fingers now down, this one included. The
 * first finger becomes the candidate; any further finger cancels the stick (writing zero into
 * `out`). Returns true when a stick that was engaged was cancelled.
 */
export function floatPress(
  s: FloatingStick,
  id: number,
  x: number,
  y: number,
  fingers: number,
  out: Stick,
): boolean {
  if (fingers > 1) return floatCancel(s, out);
  if (s.pointer !== null) return false;
  s.pointer = id;
  s.ox = x;
  s.oy = y;
  s.engaged = false;
  return false;
}

/**
 * The finger `id` moved to (x, y). Engages the stick once it has drifted past `TAP_MAX_PX`, and
 * while engaged writes its deflection into `out`. Returns whether the stick is engaged.
 */
export function floatMove(
  s: FloatingStick,
  id: number,
  x: number,
  y: number,
  p: SteeringParams,
  out: Stick,
): boolean {
  if (id !== s.pointer) return s.engaged;
  const dx = x - s.ox;
  const dy = y - s.oy;
  if (!s.engaged && Math.hypot(dx, dy) > TAP_MAX_PX) s.engaged = true;
  if (s.engaged) stickFromOffset(dx, dy, p, out);
  return s.engaged;
}

/** The finger `id` lifted or was lost. Ends the stick if it was that finger. Returns true then. */
export function floatRelease(s: FloatingStick, id: number, out: Stick): boolean {
  if (id !== s.pointer) return false;
  floatCancel(s, out);
  return true;
}

/** Ends the stick and zeroes `out`. Returns true when it had been engaged. */
export function floatCancel(s: FloatingStick, out: Stick): boolean {
  const was = s.engaged;
  s.pointer = null;
  s.engaged = false;
  out.x = 0;
  out.z = 0;
  return was;
}
