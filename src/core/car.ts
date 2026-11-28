/**
 * The car's motion: an arcade model of our own (ADR 5). A point with a heading and a speed, a
 * turning circle that widens with speed, and a circle that is pushed out of whatever it touches.
 * Pure numbers, so it runs the same in a test as on screen.
 *
 * One unit is one metre and speeds are metres a second. A heading is an angle in radians: 0
 * faces +Z and it grows toward +X, so forward is `(sin h, cos h)`. The car's right-hand side at
 * heading 0 is −X, so steering right makes the heading smaller.
 */
export const CAR = {
  /** The car is a circle of this radius when it meets something solid. */
  radius: 1.1,
  maxSpeed: 26,
  grassSpeed: 11,
  reverseSpeed: 7,
  accel: 14,
  reverseAccel: 8,
  brake: 30,
  /** How fast the car slows with no throttle. */
  coast: 3,
  /** How fast speed above the surface's limit is taken off. */
  grassDrag: 18,
  /** The turning circle's radius is `turnRadiusMin + turnRadiusPerSpeed · |speed|`. */
  turnRadiusMin: 4.5,
  turnRadiusPerSpeed: 0.6,
  /** How fast the wheel follows the input, per second. */
  steerRate: 6,
  /** The share of its speed the car keeps after touching something solid. */
  wallKeep: 0.35,
  /** Simulation steps a second, whatever the frame rate. */
  stepHz: 120,
} as const;

export interface CarState {
  x: number;
  z: number;
  heading: number;
  /** Metres a second along the heading; negative in reverse. */
  speed: number;
  /** Where the wheel is, −1 to 1; +1 is full right. It follows the input, a little behind. */
  steer: number;
}

/** What the driver asks for. Each is −1 to 1; `steer` +1 is right, `throttle` −1 brakes, then reverses. */
export interface CarInput {
  throttle: number;
  steer: number;
}

export type Surface = 'tarmac' | 'grass';

/** Something solid, seen from above: a box with its sides along the axes, or a circle. */
export type Collider =
  | { kind: 'box'; x: number; z: number; halfX: number; halfZ: number }
  | { kind: 'circle'; x: number; z: number; r: number };

export interface World {
  colliders: readonly Collider[];
  /** The edge of the world. The car's whole circle stays inside it. */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

/** Wraps an angle to (−π, π]. */
export function wrapAngle(a: number): number {
  if (a > -Math.PI && a <= Math.PI) return a;
  const w = Math.atan2(Math.sin(a), Math.cos(a));
  return w <= -Math.PI ? Math.PI : w;
}

/** Moves `v` toward `target` by at most `step`, without passing it. */
function approach(v: number, target: number, step: number): number {
  return v < target ? Math.min(target, v + step) : Math.max(target, v - step);
}

/** Pushes the car's circle out of one collider. Returns whether it was touching. */
function pushOut(state: CarState, c: Collider): boolean {
  const radius = CAR.radius;
  if (c.kind === 'circle') {
    const dx = state.x - c.x;
    const dz = state.z - c.z;
    const reach = c.r + radius;
    const distSq = dx * dx + dz * dz;
    if (distSq >= reach * reach) return false;
    const dist = Math.sqrt(distSq);
    // Dead centre has no way out of its own: leave toward +X.
    const nx = dist > 1e-9 ? dx / dist : 1;
    const nz = dist > 1e-9 ? dz / dist : 0;
    state.x = c.x + nx * reach;
    state.z = c.z + nz * reach;
    return true;
  }

  const dx = state.x - c.x;
  const dz = state.z - c.z;
  const overX = c.halfX + radius - Math.abs(dx);
  const overZ = c.halfZ + radius - Math.abs(dz);
  if (overX <= 0 || overZ <= 0) return false;

  const insideX = Math.abs(dx) <= c.halfX;
  const insideZ = Math.abs(dz) <= c.halfZ;
  if (!insideX && !insideZ) {
    // Off a corner: the nearest point of the box is that corner.
    const cornerX = c.x + Math.sign(dx) * c.halfX;
    const cornerZ = c.z + Math.sign(dz) * c.halfZ;
    const ex = state.x - cornerX;
    const ez = state.z - cornerZ;
    const distSq = ex * ex + ez * ez;
    if (distSq >= radius * radius) return false;
    const dist = Math.sqrt(distSq);
    state.x = cornerX + (dist > 1e-9 ? ex / dist : Math.sign(dx)) * radius;
    state.z = cornerZ + (dist > 1e-9 ? ez / dist : 0) * radius;
    return true;
  }
  // Against a side, or inside: leave by the shortest way.
  if (insideX && (!insideZ || overZ <= overX)) {
    state.z = c.z + (dz >= 0 ? 1 : -1) * (c.halfZ + radius);
  } else {
    state.x = c.x + (dx >= 0 ? 1 : -1) * (c.halfX + radius);
  }
  return true;
}

/** Keeps the car's circle inside the boundary. Returns whether it was touching. */
function keepInside(state: CarState, bounds: World['bounds']): boolean {
  const radius = CAR.radius;
  const x = Math.min(bounds.maxX - radius, Math.max(bounds.minX + radius, state.x));
  const z = Math.min(bounds.maxZ - radius, Math.max(bounds.minZ + radius, state.z));
  const touched = x !== state.x || z !== state.z;
  state.x = x;
  state.z = z;
  return touched;
}

/**
 * Advances the car by `dt` seconds on `surface`, changing `state` in place. It allocates
 * nothing. Call it in fixed steps (`core/sim.ts`): the result depends on the step length.
 */
export function stepCar(
  state: CarState,
  input: Readonly<CarInput>,
  dt: number,
  surface: Surface,
  world: World,
): void {
  // 1. The wheel follows the input.
  state.steer += (input.steer - state.steer) * Math.min(1, CAR.steerRate * dt);

  // 2. Throttle, brake, reverse or coast.
  const throttle = input.throttle;
  if (throttle > 0) {
    if (state.speed < 0) state.speed = Math.min(0, state.speed + CAR.brake * dt);
    else state.speed += CAR.accel * throttle * dt;
  } else if (throttle < 0) {
    if (state.speed > 0.5) state.speed = Math.max(0, state.speed + CAR.brake * throttle * dt);
    else state.speed += CAR.reverseAccel * throttle * dt;
  } else {
    state.speed = approach(state.speed, 0, CAR.coast * dt);
  }

  // 3. The surface's limit: speed above it comes off gradually, never at once.
  const top = surface === 'grass' ? CAR.grassSpeed : CAR.maxSpeed;
  if (state.speed > top) state.speed = Math.max(top, state.speed - CAR.grassDrag * dt);
  if (state.speed < -CAR.reverseSpeed) state.speed = -CAR.reverseSpeed;

  // 4. Turn on a circle that widens with speed. Signed speed makes reversing steer the natural way.
  const turnRadius = CAR.turnRadiusMin + CAR.turnRadiusPerSpeed * Math.abs(state.speed);
  state.heading = wrapAngle(state.heading - state.steer * (state.speed / turnRadius) * dt);

  // 5. Move.
  state.x += Math.sin(state.heading) * state.speed * dt;
  state.z += Math.cos(state.heading) * state.speed * dt;

  // 6. Leave anything solid by the shortest way, and lose speed once for the step.
  let touched = false;
  const colliders = world.colliders;
  for (let i = 0; i < colliders.length; i++) {
    if (pushOut(state, colliders[i]!)) touched = true;
  }
  if (keepInside(state, world.bounds)) touched = true;
  if (touched) state.speed *= CAR.wallKeep;
}
