import type { Route } from '../core/route.ts';

/**
 * The armed box the car is in while driving: its index in `PLACE_BOXES` (`core/layout.ts`), or
 * −1 for none, and the route it opens. The `Driver` writes it when it changes; the place button
 * and the keys read it. A tiny external store, read with `useSyncExternalStore`. It holds the
 * route itself so the interface needs nothing from the layout.
 */
let zone = -1;
let route: Route | null = null;
const listeners = new Set<() => void>();

export function currentZone(): number {
  return zone;
}

/** The place the armed box opens, or `null` when the car is in none. */
export function currentZoneRoute(): Route | null {
  return route;
}

/** Call only when the zone has changed (compare with `currentZone` first). */
export function setZone(next: number, opens: Route | null): void {
  if (next === zone) return;
  zone = next;
  route = opens;
  for (const l of listeners) l();
}

export function subscribeZone(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}
