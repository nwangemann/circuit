import { wrapAngle, type CarInput, type CarState } from './car.ts';
import { nearestOnTrack, poseAt, type TrackNearest, type TrackPose } from './track.ts';

/**
 * A driver that follows the centre line: it aims at a point on the line a little way ahead and
 * steers toward it (pure pursuit). The drivability test uses it to prove the circuit can be
 * lapped flat out, and it is the base for moving the car without a visitor at the wheel.
 */
export const DRIVER = {
  /** Aim at least this far ahead, in metres. */
  minAhead: 6,
  /** And further at speed: this many metres per metre a second. */
  aheadPerSpeed: 0.45,
  /** Steering per radian of error, before it is limited to full lock. */
  gain: 2.5,
} as const;

const nearest: TrackNearest = { index: 0, distance: 0, along: 0 };
const aim: TrackPose = { x: 0, z: 0, heading: 0 };

/** How far ahead on the centre line the driver aims at a given speed. */
export function aheadFor(speed: number): number {
  return Math.max(DRIVER.minAhead, DRIVER.aheadPerSpeed * Math.abs(speed));
}

/**
 * The steering that turns a car toward a point, from −1 to 1. A point to the car's right is a
 * smaller heading, and +1 steers right, so the sign is turned over.
 */
export function steerToward(state: Readonly<CarState>, x: number, z: number): number {
  const error = wrapAngle(Math.atan2(x - state.x, z - state.z) - state.heading);
  return Math.min(1, Math.max(-1, -DRIVER.gain * error));
}

/**
 * The input for following the centre line from where the car is, at `throttle`. Writes into
 * `out` and returns it. Allocates nothing.
 */
export function followTrack<T extends CarInput>(
  state: Readonly<CarState>,
  throttle: number,
  out: T,
): T {
  nearestOnTrack(state.x, state.z, nearest);
  poseAt(nearest.along + aheadFor(state.speed), aim);
  out.throttle = throttle;
  out.steer = steerToward(state, aim.x, aim.z);
  return out;
}
