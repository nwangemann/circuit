/**
 * Whether the scene should draw: the page is hidden (another tab, a minimised window), or the
 * browser has taken the WebGL context away (a GPU reset, too many contexts). A tiny external
 * store, read with `useSyncExternalStore`. The scene pauses its frame loop while either holds,
 * and while the context is lost the plain resume stands in for the scene.
 */
export interface SceneVisibility {
  pageHidden: boolean;
  contextLost: boolean;
  /** The scene has drawn at least one frame: the resume can give way to it. */
  drawn: boolean;
}

let state: SceneVisibility = { pageHidden: false, contextLost: false, drawn: false };
let started = false;
const listeners = new Set<() => void>();

function set(next: Partial<SceneVisibility>) {
  const merged = { ...state, ...next };
  if (
    merged.pageHidden === state.pageHidden &&
    merged.contextLost === state.contextLost &&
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

/** When the scene's first frames were on screen (`performance.now()`), or null before then. */
let drawnTime: number | null = null;

/** Called once, when the scene's first frames are on screen. */
export function setSceneDrawn(): void {
  // A mark for the load measurements (`npm run perf`).
  if (!state.drawn) {
    performance.mark('circuit:scene-drawn');
    drawnTime = performance.now();
  }
  set({ drawn: true });
}

/**
 * When the scene's first frames were on screen, in `performance.now()` milliseconds, or null
 * before then. The page fades the scene in from then (`index.css`, `.world.ready`).
 */
export function drawnAt(): number | null {
  return drawnTime;
}

export function subscribeVisibility(onChange: () => void): () => void {
  start();
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}
