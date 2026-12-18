import { BAY_COUNT } from '../core/layout.ts';
import { OVERTURE, createOverture } from '../core/overture.ts';
import type { Space } from '../core/route.ts';
import { MASTS } from '../core/scatter.ts';

/**
 * The opening show's values this frame (`core/overture.ts`), for the scene to read: one object,
 * written by `Overture` before anything that draws from it. `clock.playing` is true only while
 * the show runs; the rest of the time the values are the show's end, with everything lit, and
 * the answer to the title card's destinations on top (`previewAt`).
 */
export const show = createOverture(MASTS.count, BAY_COUNT);

export const clock = {
  time: OVERTURE.volley.to as number,
  playing: false,
  previewing: false,
  pending: false,
};

/**
 * The answer to a destination pointed at on the title card (`state/preview.ts`), once the show
 * is over: which one (kept while it fades), how long it has been pointed at, and its strength.
 * `clock.previewing` is true while the strength is above 0.
 */
export const answer = { space: null as Space | null, time: 0, strength: 0 };

/**
 * A replay of the show asked for (the dock's Showcase button): `clock.pending` until the
 * `Overture` starts it on its next frame; `replays` counts them, so the title card can hide
 * again and rise with the show.
 */
let replays = 0;
const replayListeners = new Set<() => void>();

export function startReplay(): void {
  clock.pending = true;
  replays += 1;
  for (const l of replayListeners) l();
}

export function replayCount(): number {
  return replays;
}

export function subscribeReplays(onChange: () => void): () => void {
  replayListeners.add(onChange);
  return () => replayListeners.delete(onChange);
}
