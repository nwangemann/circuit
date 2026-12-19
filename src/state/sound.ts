/**
 * Whether the circuit's sound is on. A tiny external store with no audio code in it: the engine
 * (`audio/engine.ts`) is a separate chunk, loaded on the first switch-on, which is always the
 * visitor's own click or key, so no audio context exists before then. Nothing is stored.
 */
let on = false;
let loading: Promise<typeof import('../audio/engine.ts')> | null = null;
const listeners = new Set<() => void>();

export function soundOn(): boolean {
  return on;
}

export function subscribeSound(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export async function toggleSound(): Promise<void> {
  on = !on;
  for (const l of listeners) l();
  const wanted = on;
  loading ??= import('../audio/engine.ts');
  const engine = await loading;
  if (on !== wanted) return;
  if (wanted) engine.start();
  else engine.suspend();
}
