/**
 * The jump: a low ramp across the road. A slow car rolls up it and down its back; a fast one
 * leaves the lip and falls back on a ballistic arc. The car's motion over the ground stays the
 * 2D model of `core/car.ts` (ADR 5): everything here is a height above that ground, for the
 * picture, and the word that the car is in the air, which the simulation uses to take the
 * steering and the throttle away until it lands. Pure numbers.
 */
export const JUMP = {
  /** The ramp, along the road: this many meters up to the lip, then down its back. */
  rise: 5,
  fall: 1.5,
  /** The lip's height, meters. */
  height: 0.4,
  /** At or above this speed (m/s) over the lip, in the lap's direction, the car leaves the ground. */
  minSpeed: 14,
  /** The upward speed at the lip, per meter a second of the car's own. */
  liftPerSpeed: 0.2,
  /** Meters a second squared. With the lift above, top speed stays up for about 0.7 s. */
  gravity: 16,
  /** The steepest climb or fall the body shows, as rise over run. */
  maxClimb: 0.35,
  /** The landing's squash: the share of the body's height lost per m/s of landing speed. */
  squashPerSpeed: 0.035,
  /** And at most this share. */
  squashMax: 0.2,
  /** How fast the squash dies away, 1/s, and how fast it rebounds, rad/s. */
  squashDecay: 9,
  squashOmega: 22,
} as const;

/** Where a ramp is: its lip, in meters along the lap, on a lap of `lapLength`. */
export interface Ramp {
  lip: number;
  /** Half its width across the road. */
  halfWidth: number;
  lapLength: number;
}

export interface Jump {
  /** The height of the car's wheels over flat ground, meters. */
  y: number;
  /** The height of the ground under the car: the ramp's surface, or 0. */
  ground: number;
  /** Upward speed while in the air, m/s. */
  vy: number;
  airborne: boolean;
  /** How steeply the car is climbing (positive) or falling, as rise over run, limited to `maxClimb`. */
  climb: number;
  /** The downward speed of the latest landing, m/s, and the seconds since it. */
  impact: number;
  sinceLanding: number;
}

export function createJump(): Jump {
  return { y: 0, ground: 0, vy: 0, airborne: false, climb: 0, impact: 0, sinceLanding: 1e9 };
}

/** Puts the car back on flat ground, with nothing left of a jump. */
export function resetJump(jump: Jump): void {
  jump.y = 0;
  jump.ground = 0;
  jump.vy = 0;
  jump.airborne = false;
  jump.climb = 0;
  jump.impact = 0;
  jump.sinceLanding = 1e9;
}

/** Meters from the lip to `along`, the short way round the lap: negative before it. */
export function fromLip(along: number, ramp: Readonly<Ramp>): number {
  const half = ramp.lapLength / 2;
  return ((((along - ramp.lip + half) % ramp.lapLength) + ramp.lapLength) % ramp.lapLength) - half;
}

/**
 * The ramp's height at a place given as meters along the lap and meters from the center line.
 */
export function rampHeight(along: number, distance: number, ramp: Readonly<Ramp>): number {
  if (Math.abs(distance) > ramp.halfWidth) return 0;
  const d = fromLip(along, ramp);
  if (d < -JUMP.rise || d > JUMP.fall) return 0;
  return JUMP.height * (d <= 0 ? 1 + d / JUMP.rise : 1 - d / JUMP.fall);
}

const clampClimb = (v: number): number => Math.max(-JUMP.maxClimb, Math.min(JUMP.maxClimb, v));

/**
 * One step of `dt` seconds. The car was `alongBefore` meters round the lap and is now at `along`,
 * `distance` from the center line, moving at `speed`. On the ground the height follows the ramp;
 * crossing the lip forward at `minSpeed` or more starts a flight, which ends where the arc meets
 * the ground again. Changes `jump` in place and allocates nothing.
 */
export function stepJump(
  jump: Jump,
  ramp: Readonly<Ramp>,
  alongBefore: number,
  along: number,
  distance: number,
  speed: number,
  dt: number,
): void {
  jump.sinceLanding += dt;
  jump.ground = rampHeight(along, distance, ramp);
  if (jump.airborne) {
    jump.vy -= JUMP.gravity * dt;
    jump.y += jump.vy * dt;
    if (jump.y <= jump.ground) {
      jump.impact = -jump.vy;
      jump.sinceLanding = 0;
      jump.y = jump.ground;
      jump.vy = 0;
      jump.airborne = false;
      jump.climb = 0;
    } else jump.climb = clampClimb(jump.vy / Math.max(Math.abs(speed), 1));
    return;
  }
  const before = fromLip(alongBefore, ramp);
  const now = fromLip(along, ramp);
  const overLip = before < 0 && now >= 0 && now < JUMP.fall && before > -JUMP.rise;
  if (overLip && speed >= JUMP.minSpeed && Math.abs(distance) <= ramp.halfWidth) {
    jump.airborne = true;
    jump.vy = JUMP.liftPerSpeed * speed;
    // From the lip, with the part of the step already past it.
    jump.y = JUMP.height + jump.vy * dt * (now / Math.max(now - before, 1e-6));
    jump.climb = clampClimb(jump.vy / speed);
    return;
  }
  const moved = Math.abs(speed) * dt;
  if (moved > 1e-5) jump.climb = clampClimb(((jump.ground - jump.y) / moved) * Math.sign(speed));
  jump.y = jump.ground;
}

/** How long a flight from the lip at `speed` lasts over flat ground, seconds. */
export function airTime(speed: number): number {
  if (speed < JUMP.minSpeed) return 0;
  const vy = JUMP.liftPerSpeed * speed;
  const g = JUMP.gravity;
  return (vy + Math.sqrt(vy * vy + 2 * g * JUMP.height)) / g;
}

/**
 * The body's squash after a landing: the share of its height it has lost (negative on the
 * rebound). It starts from nothing, dips, springs back and is gone in about half a second.
 */
export function squashAt(sinceLanding: number, impact: number): number {
  if (sinceLanding > 1) return 0;
  const size = Math.min(JUMP.squashMax, JUMP.squashPerSpeed * impact);
  return (
    size * Math.exp(-JUMP.squashDecay * sinceLanding) * Math.sin(JUMP.squashOmega * sinceLanding)
  );
}
