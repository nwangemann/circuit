/**
 * Whether the key list is showing. A tiny external store, read with `useSyncExternalStore`:
 * `?` toggles it (`useKeys`), and the list's own Close button and `Esc` hide it.
 */
let open = false;
const listeners = new Set<() => void>();

export function helpOpen(): boolean {
  return open;
}

export function setHelpOpen(next: boolean): void {
  if (next === open) return;
  open = next;
  for (const l of listeners) l();
}

export function subscribeHelp(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}
