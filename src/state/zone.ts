/**
 * The armed box the car is in while driving, as an index into `PLACE_BOXES` (`core/layout.ts`),
 * or −1 for none. The `Driver` writes it every frame from the session; listeners hear only when
 * it changes. A tiny external store, read with `useSyncExternalStore`; the place button shows
 * from it.
 */
let zone = -1;
const listeners = new Set<() => void>();

export function currentZone(): number {
  return zone;
}

/** Cheap to call every frame: it notifies only on a change. */
export function setZone(next: number): void {
  if (next === zone) return;
  zone = next;
  for (const l of listeners) l();
}

export function subscribeZone(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}
