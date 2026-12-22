/**
 * The moments of the scene's start, in order: the page's own script has run, the scene's code
 * has arrived, the renderer exists, the whole scene has mounted, its shaders have compiled, the
 * lit look is in place, and the opening show has begun. Each is marked once
 * (`performance.mark('circuit:<stage>')`), for the load measurements; the first frames have
 * their own mark in `state/visibility.ts`.
 *
 * The loading sign's lamps count them: the script in `index.html` lights the first lamp
 * (`data-stage="1"` on the root element) and each stage reached before the show lights one
 * more, so a lamp is lit only for something that has happened and none ever goes out
 * (`.scene-loader` in `index.css`).
 */
export type Stage = 'shell' | 'scene-chunk' | 'canvas' | 'mounted' | 'compiled' | 'look' | 'show';

const reachedStages = new Set<Stage>();
let last = 0;

/** When the latest stage was reached, in `performance.now()` milliseconds; 0 before the first. */
export function lastStageAt(): number {
  return last;
}

/** Marks a stage the first time it is reached; later calls do nothing. */
export function reached(stage: Stage): void {
  if (reachedStages.has(stage)) return;
  reachedStages.add(stage);
  last = performance.now();
  performance.mark(`circuit:${stage}`);
  const root = document.documentElement;
  if (stage !== 'show' && root.dataset.stage) root.dataset.stage = String(reachedStages.size + 1);
}
