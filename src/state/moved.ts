/**
 * Whether the visitor has driven yet: false until the first throttle or brake input, then true
 * for the rest of the visit. A tiny external store, read with `useSyncExternalStore`. The title
 * block shrinks when it turns true. `markMoved` is cheap to call every frame: it notifies once.
 */
let moved = false;
const listeners = new Set<() => void>();

export function hasMoved(): boolean {
  return moved;
}

export function markMoved(): void {
  if (moved) return;
  moved = true;
  for (const l of listeners) l();
}

export function subscribeMoved(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}
