/**
 * The project in focus while driving: the bay whose slice of the paddock the car is in
 * (`core/sectors.ts`), 0 to 5, or −1 when the car is not on the pad. The `Driver` writes it
 * when it changes; the focus card, the bays' lights and the keys read it. A tiny external
 * store, read with `useSyncExternalStore`.
 */
let focus = -1;
const listeners = new Set<() => void>();

export function currentFocus(): number {
  return focus;
}

/** Cheap to call every frame: it notifies only on a change. */
export function setFocus(next: number): void {
  if (next === focus) return;
  focus = next;
  for (const l of listeners) l();
}

export function subscribeFocus(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}
