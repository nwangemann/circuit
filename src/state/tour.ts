/**
 * The guided lap's state, for the interface and the scene. Plain values the scene writes: `on`
 * while the car drives itself, `card` the career stop's index whose card shows (or −1), `shot`
 * the camera shot in use, `idle` for the idle view. Holds no layout or track import.
 */
export interface TourState {
  on: boolean;
  card: number;
  shot: number;
  idle: boolean;
  /** The hero window is open (`core/hero.ts`), and the ramp's lip as a share of the lap. */
  hero: boolean;
  heroAt: number;
}

/** The world's time scale this frame: 1, or `HERO.scale` inside the hero window. */
let scale = 1;
export const timeScale = (): number => scale;
/** Written by the `Driver` each frame; mutates a number, so it allocates nothing. */
export function setTimeScale(value: number): void {
  scale = value;
}

let state: TourState = { on: false, card: -1, shot: 0, idle: false, hero: false, heroAt: 0 };
const listeners = new Set<() => void>();

export function subscribeTour(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export const tourState = (): Readonly<TourState> => state;

/** Merges a change. Subscribers hear of it only when `on`, `card` or `idle` changed. */
export function setTour(partial: Partial<TourState>): void {
  const next = { ...state, ...partial };
  const changed = next.on !== state.on || next.card !== state.card || next.idle !== state.idle;
  state = changed ? next : Object.assign(state, partial);
  if (changed) for (const l of listeners) l();
}

let handler: (() => void) | null = null;

export function setTourHandler(fn: (() => void) | null): void {
  handler = fn;
}

/** Starts the guided lap, or stops it if it is on. Does nothing with no handler. */
export function requestTour(): void {
  handler?.();
}
