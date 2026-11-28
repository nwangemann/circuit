/**
 * The chase camera that follows the car while driving (docs/world.md, "Camera"). Distances are
 * in metres behind, above and ahead of the car; the lambdas are damping rates per second.
 */
export const CHASE = {
  fovDeg: 50,
  back: 8.5,
  backPerSpeed: 2.5,
  up: 4.2,
  ahead: 6,
  targetY: 1.2,
  yawLambda: 4.5,
  positionLambda: 8,
  portraitAspect: 0.7,
  portraitBack: 1.25,
  portraitUp: 1.2,
} as const;
