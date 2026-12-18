import { wrapAngle } from './car.ts';
import { damp } from './damp.ts';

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
  /** The share of the car's height off the ground (a jump) the camera and its aim rise by. */
  liftCamera: 0.35,
  liftTarget: 0.6,
  /** Degrees the view widens by under a boost, and how fast it follows, 1/s. */
  boostFov: 6,
  fovLambda: 4,
} as const;

/** The chase camera's own state: its lazy yaw, where it stands and what it looks at. */
export interface Chase {
  /** False until the first step, which places the camera instead of damping it. */
  ready: boolean;
  yaw: number;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetY: number;
  targetZ: number;
}

/** What the chase camera follows. */
export interface ChaseSubject {
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** Height off the ground, metres; 0 when left out. */
  y?: number;
}

export function createChase(): Chase {
  return { ready: false, yaw: 0, x: 0, y: 0, z: 0, targetX: 0, targetY: 0, targetZ: 0 };
}

/**
 * Moves the camera one frame of `dt` seconds after `car`. The yaw follows the car's heading the
 * short way round, a little lazily, so reversing does not swing it; the camera stands behind
 * along that yaw, further back the faster the car goes, and higher and further back on a portrait
 * window (`aspect` below `portraitAspect`). It looks a little ahead of the car, and rises with it
 * by a share of a jump's height, so the car climbs in the frame without leaving it. The first step,
 * and every step under reduced motion, places it outright. Writes into `c` and returns it.
 */
export function stepChase(
  c: Chase,
  car: Readonly<ChaseSubject>,
  aspect: number,
  dt: number,
  reduced: boolean,
  maxSpeed: number,
): Chase {
  const snap = reduced || !c.ready;
  c.yaw = snap
    ? car.heading
    : wrapAngle(c.yaw + (1 - Math.exp(-CHASE.yawLambda * dt)) * wrapAngle(car.heading - c.yaw));
  const portrait = aspect < CHASE.portraitAspect;
  const back =
    (CHASE.back + (CHASE.backPerSpeed * Math.abs(car.speed)) / maxSpeed) *
    (portrait ? CHASE.portraitBack : 1);
  // Under reduced motion there is no jump, so the height is always 0 there.
  const lift = car.y ?? 0;
  const up = CHASE.up * (portrait ? CHASE.portraitUp : 1) + lift * CHASE.liftCamera;
  const wantX = car.x - Math.sin(c.yaw) * back;
  const wantZ = car.z - Math.cos(c.yaw) * back;
  if (snap) {
    c.x = wantX;
    c.y = up;
    c.z = wantZ;
  } else {
    c.x = damp(c.x, wantX, CHASE.positionLambda, dt);
    c.y = damp(c.y, up, CHASE.positionLambda, dt);
    c.z = damp(c.z, wantZ, CHASE.positionLambda, dt);
  }
  c.targetX = car.x + Math.sin(car.heading) * CHASE.ahead;
  c.targetY = CHASE.targetY + lift * CHASE.liftTarget;
  c.targetZ = car.z + Math.cos(car.heading) * CHASE.ahead;
  c.ready = true;
  return c;
}

/**
 * The chase camera's field of view a frame of `dt` seconds on from `fov`: it widens a little
 * while a boost shows (`boost`, 0 to 1) and comes back after. Under reduced motion it stays put.
 */
export function chaseFov(fov: number, boost: number, dt: number, reduced: boolean): number {
  if (reduced) return CHASE.fovDeg;
  return damp(fov, CHASE.fovDeg + CHASE.boostFov * boost, CHASE.fovLambda, dt);
}
