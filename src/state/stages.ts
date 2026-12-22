/**
 * The moments of the scene's start, in order: its code has arrived, the renderer exists, the
 * whole scene has mounted, its shaders have compiled, the lit look is in place, and the opening
 * show has begun. Each is marked once (`performance.mark('circuit:<stage>')`), for the load
 * measurements; the first frames have their own mark in `state/visibility.ts`.
 */
export type Stage = 'scene-chunk' | 'canvas' | 'mounted' | 'compiled' | 'look' | 'show';

const reachedStages = new Set<Stage>();

/** Marks a stage the first time it is reached; later calls do nothing. */
export function reached(stage: Stage): void {
  if (reachedStages.has(stage)) return;
  reachedStages.add(stage);
  performance.mark(`circuit:${stage}`);
}
