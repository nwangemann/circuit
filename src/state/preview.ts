import type { Space } from '../core/route.ts';

/**
 * The destination pointed at or focused on the landing's title card, or `null`: the scene
 * previews where a choice leads before it is made. The card writes it; the scene reads it. A
 * tiny external store, read with `useSyncExternalStore`, that notifies only on a change.
 */
let previewed: Space | null = null;
const listeners = new Set<() => void>();

export function currentPreview(): Space | null {
  return previewed;
}

export function setPreview(next: Space | null): void {
  if (next === previewed) return;
  previewed = next;
  for (const l of listeners) l();
}

export function subscribePreview(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}
