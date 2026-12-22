/**
 * Whether the scene should draw: the page is hidden (another tab, a minimised window), or the
 * browser has taken the WebGL context away (a GPU reset, too many contexts). A tiny external
 * store, read with `useSyncExternalStore`. The scene pauses its frame loop while either holds,
 * and while the context is lost the plain resume stands in for the scene.
 */
export interface SceneVisibility {
  pageHidden: boolean;
  contextLost: boolean;
  /** The scene has drawn its first frames and waits, unseen, to be opened. */
  ready: boolean;
  /** The scene has been opened: the resume gives way to it. */
  drawn: boolean;
}

let state: SceneVisibility = {
  pageHidden: false,
  contextLost: false,
  ready: false,
  drawn: false,
};
let started = false;
const listeners = new Set<() => void>();

function set(next: Partial<SceneVisibility>) {
  const merged = { ...state, ...next };
  if (
    merged.pageHidden === state.pageHidden &&
    merged.contextLost === state.contextLost &&
    merged.ready === state.ready &&
    merged.drawn === state.drawn
  ) {
    return;
  }
  state = merged;
  for (const l of listeners) l();
}

function start() {
  if (started) return;
  started = true;
  state = { ...state, pageHidden: document.hidden };
  document.addEventListener('visibilitychange', () => set({ pageHidden: document.hidden }));
}

/** The current state; the object keeps its identity until something changes. */
export function sceneVisibility(): SceneVisibility {
  start();
  return state;
}

export function setContextLost(lost: boolean): void {
  set({ contextLost: lost });
}

/** When the scene was opened (`performance.now()`), or null before then. */
let drawnTime: number | null = null;

/**
 * Called once, when the scene's first frames have been drawn. Nobody sees them yet: the page
 * decides when the scene opens (`openScene`), and the scene stops drawing until then.
 */
export function setSceneReady(): void {
  // A mark for the load measurements (`npm run perf`).
  if (!state.ready) performance.mark('circuit:scene-drawn');
  set({ ready: true });
}

/** Opens the scene: the resume gives way to it, and the opening show may start. */
export function openScene(): void {
  if (!state.ready || state.drawn) return;
  performance.mark('circuit:opened');
  drawnTime = performance.now();
  set({ drawn: true });
}

/**
 * When the scene was opened, in `performance.now()` milliseconds, or null before then. The page
 * fades the scene in from then (`index.css`, `.world.ready`).
 */
export function drawnAt(): number | null {
  return drawnTime;
}

export function subscribeVisibility(onChange: () => void): () => void {
  start();
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}
