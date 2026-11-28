/**
 * Turns scroll-wheel, trackpad and swipe input into route steps: at most one step per
 * gesture. Pure state and maths; `ui/useGestures.ts` feeds it DOM events.
 *
 * A trackpad flick arrives as a stream of wheel events that keeps going after the fingers lift
 * (inertia). So after a step the accumulator stays locked until the stream has been quiet for
 * `cooldownMs`: every event during the lock extends it, and the flick's tail cannot step again.
 */

export type Step = 1 | -1 | 0;

export interface GestureParams {
  /** Wheel distance in pixels that makes a step. */
  wheelThreshold: number;
  /** Swipe distance in pixels that makes a step. */
  swipeThreshold: number;
  /** Quiet time after a step before the next one can start. */
  cooldownMs: number;
  /** A pause this long between wheel events starts a new gesture from zero. */
  idleMs: number;
}

export const GESTURE: Readonly<GestureParams> = {
  wheelThreshold: 60,
  swipeThreshold: 50,
  cooldownMs: 350,
  idleMs: 200,
};

export interface GestureState {
  /** Wheel distance gathered in the current gesture, signed. */
  sum: number;
  /** Time of the last wheel event, ms. */
  lastAt: number;
  /** No step before this time, ms. */
  lockedUntil: number;
}

export function createGesture(): GestureState {
  return { sum: 0, lastAt: -Infinity, lockedUntil: -Infinity };
}

/** `WheelEvent.deltaMode` values. */
const LINE = 1;
const PAGE = 2;
const LINE_PX = 16;
const PAGE_PX = 800;

/**
 * One wheel event as a signed distance in pixels along its main axis: positive is forward
 * (scrolling down or right), negative is back.
 */
export function wheelPixels(deltaX: number, deltaY: number, deltaMode: number): number {
  const scale = deltaMode === LINE ? LINE_PX : deltaMode === PAGE ? PAGE_PX : 1;
  const main = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
  return main * scale;
}

/** Feeds one wheel event (`delta` from `wheelPixels`); returns the step it completes, if any. */
export function wheelStep(
  state: GestureState,
  delta: number,
  nowMs: number,
  p: GestureParams = GESTURE,
): Step {
  const gap = nowMs - state.lastAt;
  state.lastAt = nowMs;
  if (nowMs < state.lockedUntil) {
    state.lockedUntil = nowMs + p.cooldownMs;
    return 0;
  }
  // A pause, or a turn the other way, starts over.
  if (gap > p.idleMs || Math.sign(delta) !== Math.sign(state.sum)) state.sum = 0;
  state.sum += delta;
  if (Math.abs(state.sum) < p.wheelThreshold) return 0;
  const step: Step = state.sum > 0 ? 1 : -1;
  state.sum = 0;
  state.lockedUntil = nowMs + p.cooldownMs;
  return step;
}

/**
 * A finished swipe, from where the finger went down to where it lifted (`dx`, `dy` in pixels).
 * Swiping left or up moves forward, as if pushing the next item into view. A swipe shorter
 * than the threshold, or one inside the cool-down, does nothing.
 */
export function swipeStep(
  state: GestureState,
  dx: number,
  dy: number,
  nowMs: number,
  p: GestureParams = GESTURE,
): Step {
  if (nowMs < state.lockedUntil) return 0;
  const main = Math.abs(dx) > Math.abs(dy) ? dx : dy;
  if (Math.abs(main) < p.swipeThreshold) return 0;
  state.lockedUntil = nowMs + p.cooldownMs;
  return main < 0 ? 1 : -1;
}
