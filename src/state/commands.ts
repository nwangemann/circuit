/**
 * Requests from the interface to the scene that are not routes: today only "put the car back in
 * the garage" (`R`). The `Driver` registers the handler while it is mounted; a request with no
 * handler (the scene has not loaded) does nothing.
 */
let reset: (() => void) | null = null;

export function setResetHandler(handler: (() => void) | null): void {
  reset = handler;
}

export function requestReset(): void {
  reset?.();
}
