import { describe, expect, it } from 'vitest';
import { GESTURE, createGesture, swipeStep, wheelPixels, wheelStep } from './gesture.ts';

/** Feeds a stream of wheel deltas `every` ms apart; returns the steps made. */
function feed(deltas: number[], every = 16, start = 0, state = createGesture()) {
  return deltas.map((d, i) => wheelStep(state, d, start + i * every)).filter((s) => s !== 0);
}

describe('wheelPixels', () => {
  it('takes the main axis and turns lines and pages into pixels', () => {
    expect(wheelPixels(0, 40, 0)).toBe(40);
    expect(wheelPixels(-30, 5, 0)).toBe(-30);
    expect(wheelPixels(0, 3, 1)).toBe(48);
    expect(wheelPixels(0, -1, 2)).toBeLessThan(-GESTURE.wheelThreshold);
  });
});

describe('wheelStep', () => {
  it('makes one step once the threshold is passed', () => {
    expect(feed([20, 20, 30])).toEqual([1]);
    expect(feed([-100])).toEqual([-1]);
  });

  it('makes exactly one step for a trackpad flick with a long inertia tail', () => {
    // 1.5 s of events, large at first and fading, 16 ms apart.
    const flick = Array.from({ length: 94 }, (_, i) => Math.max(1, 80 * 0.96 ** i));
    expect(feed(flick)).toEqual([1]);
  });

  it('allows the next step after the stream has been quiet for the cool-down', () => {
    const state = createGesture();
    expect(feed([100, 100, 100], 16, 0, state)).toEqual([1]);
    const later = 32 + GESTURE.cooldownMs + 1;
    expect(feed([100], 16, later, state)).toEqual([1]);
  });

  it('forgets small movements after a pause', () => {
    const state = createGesture();
    expect(feed([40], 16, 0, state)).toEqual([]);
    expect(feed([40], 16, GESTURE.idleMs + 1, state)).toEqual([]);
  });

  it('starts over when the direction turns', () => {
    expect(feed([50, -50, -20])).toEqual([-1]);
  });
});

describe('swipeStep', () => {
  it('swiping left or up steps forward, right or down steps back', () => {
    expect(swipeStep(createGesture(), -80, 10, 0)).toBe(1);
    expect(swipeStep(createGesture(), 5, -80, 0)).toBe(1);
    expect(swipeStep(createGesture(), 80, 0, 0)).toBe(-1);
    expect(swipeStep(createGesture(), 0, 80, 0)).toBe(-1);
  });

  it('ignores short movements, such as a tap', () => {
    expect(swipeStep(createGesture(), 10, 4, 0)).toBe(0);
  });

  it('ignores a second swipe inside the cool-down', () => {
    const state = createGesture();
    expect(swipeStep(state, -80, 0, 0)).toBe(1);
    expect(swipeStep(state, -80, 0, 100)).toBe(0);
    expect(swipeStep(state, -80, 0, GESTURE.cooldownMs + 1)).toBe(1);
  });
});
