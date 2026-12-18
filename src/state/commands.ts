/**
 * Requests from the interface to the scene that are not routes: "put the car back in the
 * garage" (`R`), and "play the opening show again" (below). The `Driver` registers the reset
 * handler while it is mounted; a request with no handler (the scene has not loaded) does nothing.
 */
let reset: (() => void) | null = null;

export function setResetHandler(handler: (() => void) | null): void {
  reset = handler;
}

export function requestReset(): void {
  reset?.();
}

/**
 * "Play the opening show again" (the dock's Showcase button). The `Overture` registers the
 * handler while the scene is mounted and motion is allowed; the button shows only while there
 * is one (`canReplay`).
 */
let replay: (() => void) | null = null;
const replayListeners = new Set<() => void>();

export function setReplayHandler(handler: (() => void) | null): void {
  replay = handler;
  for (const l of replayListeners) l();
}

export function canReplay(): boolean {
  return replay !== null;
}

export function subscribeReplay(onChange: () => void): () => void {
  replayListeners.add(onChange);
  return () => replayListeners.delete(onChange);
}

export function requestReplay(): void {
  replay?.();
}
