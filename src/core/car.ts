/**
 * The car's motion: an arcade model of our own (ADR 5). A point with a heading and a speed, a
 * turning circle that widens with speed, and a circle that slides along whatever it touches.
 * Pure numbers, so it runs the same in a test as on screen.
 *
 * One unit is one meter and speeds are meters a second. A heading is an angle in radians: 0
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
  /**
   * The share of its speed the car keeps in a step spent driving straight into something solid.
   * A touch at an angle keeps more, and a glancing one nearly all (`deflect`).
   */
  wallKeep: 0.35,
  /** Simulation steps a second, whatever the frame rate. */
  stepHz: 120,
} as const;

/**
 * The boost: driving over its strip lifts the tarmac's speed limit for a while. The car still
 * has to accelerate into the room that gives it, and the extra speed comes off as gently as
 * speed does on grass once the time is up.
 */
export const BOOST = {
  /** The tarmac limit while boosted, as a multiple of `maxSpeed`. */
  top: 1.3,
  /** Seconds the lift lasts after the car leaves the strip. */
  seconds: 2,
  /** The last seconds of it, over which what shows it (the camera) lets go. */
  fade: 0.5,
} as const;

/** A boost strip: a stretch of road, from `from` meters along the lap for `length` meters. */
export interface Strip {
  from: number;
  length: number;
  /** Half its width across the road. */
  halfWidth: number;
  lapLength: number;
}

/** Whether a place, as meters along the lap and meters from the center line, is on the strip. */
export function onStrip(along: number, distance: number, strip: Readonly<Strip>): boolean {
  if (distance > strip.halfWidth) return false;
  const d = (((along - strip.from) % strip.lapLength) + strip.lapLength) % strip.lapLength;
  return d <= strip.length;
}

/** The tarmac's speed limit with `boostLeft` seconds of boost in hand. */
export function tarmacTop(boostLeft: number): number {
  return boostLeft > 0 ? CAR.maxSpeed * BOOST.top : CAR.maxSpeed;
}

/** How strongly a boost shows, 0 to 1: full until its last `fade` seconds, then letting go. */
export function boostLevel(boostLeft: number): number {
  return Math.max(0, Math.min(1, boostLeft / BOOST.fade));
}

/** How a car answers the wheel: its turning circle and how fast the wheel follows the input. */
export interface Steering {
  turnRadiusMin: number;
  turnRadiusPerSpeed: number;
  steerRate: number;
}

/**
 * The visitor's own steering: the wheel follows the hand a third faster and the circle at speed
 * is a tenth tighter than `CAR`'s. The AI cars and the guided lap keep `CAR`'s, which their line
 * and pace are tuned to (`core/pace.ts`).
 */
export const VISITOR_STEERING: Readonly<Steering> = {
  turnRadiusMin: CAR.turnRadiusMin,
  turnRadiusPerSpeed: 0.54,
  steerRate: 8,
};

export interface CarState {
  x: number;
  z: number;
  heading: number;
  /** Meters a second along the heading; negative in reverse. */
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

/**
 * What the car touched in a step, for whatever shows it (smoke, sparks). `stepCar` fills one in
 * when it is given one.
 */
export interface Contact {
  /** Whether the car's circle met anything solid this step. */
  touching: boolean;
  /** The point of the car's circle that touched. */
  x: number;
  z: number;
  /** Meters a second of travel straight into the surface that the touch took up: a hit. */
  impact: number;
  /** Meters a second of travel along the surface afterward: a scrape. */
  scrape: number;
}

export function createContact(): Contact {
  return { touching: false, x: 0, z: 0, impact: 0, scrape: 0 };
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

/**
 * The way out of what the car touched this step: the sum of the directions it was pushed in.
 * Module state, reset at each step, so a step allocates nothing.
 */
let pushX = 0;
let pushZ = 0;

/** Moves the car to a point clear of something solid and notes which way it was pushed. */
function moveOut(state: CarState, x: number, z: number): true {
  const dx = x - state.x;
  const dz = z - state.z;
  const length = Math.hypot(dx, dz);
  if (length > 0) {
    pushX += dx / length;
    pushZ += dz / length;
  }
  state.x = x;
  state.z = z;
  return true;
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
    // Dead center has no way out of its own: leave toward +X.
    const nx = dist > 1e-9 ? dx / dist : 1;
    const nz = dist > 1e-9 ? dz / dist : 0;
    return moveOut(state, c.x + nx * reach, c.z + nz * reach);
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
    return moveOut(
      state,
      cornerX + (dist > 1e-9 ? ex / dist : Math.sign(dx)) * radius,
      cornerZ + (dist > 1e-9 ? ez / dist : 0) * radius,
    );
  }
  // Against a side, or inside: leave by the shortest way.
  if (insideX && (!insideZ || overZ <= overX)) {
    return moveOut(state, state.x, c.z + (dz >= 0 ? 1 : -1) * (c.halfZ + radius));
  }
  return moveOut(state, c.x + (dx >= 0 ? 1 : -1) * (c.halfX + radius), state.z);
}

/** Keeps the car's circle inside the boundary. Returns whether it was touching. */
function keepInside(state: CarState, bounds: World['bounds']): boolean {
  const radius = CAR.radius;
  const x = Math.min(bounds.maxX - radius, Math.max(bounds.minX + radius, state.x));
  const z = Math.min(bounds.maxZ - radius, Math.max(bounds.minZ + radius, state.z));
  if (x === state.x && z === state.z) return false;
  return moveOut(state, x, z);
}

/**
 * What touching something solid does to the car's motion. Only the part of its travel that
 * points into the surface counts: `into` is 1 driving straight at it and near 0 brushing along
 * it. Speed falls with the square of that, so a glancing touch costs almost nothing and a
 * head-on one leaves `wallKeep`. The heading is turned toward the surface's own direction, the
 * more the shallower the touch, so the car slides along a wall instead of pressing into it.
 */
function deflect(state: CarState, contact: Contact | undefined): void {
  const length = Math.hypot(pushX, pushZ);
  if (length < 1e-9) return;
  const nx = pushX / length;
  const nz = pushZ / length;
  if (contact) {
    contact.touching = true;
    contact.x = state.x - nx * CAR.radius;
    contact.z = state.z - nz * CAR.radius;
    contact.scrape = Math.abs(state.speed);
  }
  // The direction of travel: backward along the heading in reverse.
  const sign = state.speed < 0 ? -1 : 1;
  const vx = Math.sin(state.heading) * sign;
  const vz = Math.cos(state.heading) * sign;
  const dot = vx * nx + vz * nz;
  if (dot >= 0) return; // Already leaving.
  const into = Math.min(1, -dot);
  if (contact) contact.impact = into * Math.abs(state.speed);

  const alongX = vx - dot * nx;
  const alongZ = vz - dot * nz;
  if (Math.hypot(alongX, alongZ) > 1e-6) {
    const turn = wrapAngle(Math.atan2(alongX, alongZ) - Math.atan2(vx, vz));
    state.heading = wrapAngle(state.heading + turn * (1 - into));
  }
  state.speed *= 1 - (1 - CAR.wallKeep) * into * into;
  if (contact) contact.scrape = Math.abs(state.speed) * Math.sqrt(1 - into * into);
}

/**
 * Advances the car by `dt` seconds on `surface`, changing `state` in place. It allocates
 * nothing. Given a `contact`, it records there what the car touched in this step. `tarmacLimit`
 * is the top speed on tarmac, for a boost (`tarmacTop`). Call it in fixed steps (`core/sim.ts`):
 * the result depends on the step length.
 */
export function stepCar(
  state: CarState,
  input: Readonly<CarInput>,
  dt: number,
  surface: Surface,
  world: World,
  contact?: Contact,
  tarmacLimit: number = CAR.maxSpeed,
  steering: Readonly<Steering> = CAR,
): void {
  if (contact) {
    contact.touching = false;
    contact.impact = 0;
    contact.scrape = 0;
  }
  // 1. The wheel follows the input.
  state.steer += (input.steer - state.steer) * Math.min(1, steering.steerRate * dt);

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
  const top = surface === 'grass' ? CAR.grassSpeed : tarmacLimit;
  if (state.speed > top) state.speed = Math.max(top, state.speed - CAR.grassDrag * dt);
  if (state.speed < -CAR.reverseSpeed) state.speed = -CAR.reverseSpeed;

  // 4. Turn on a circle that widens with speed. Signed speed makes reversing steer the natural way.
  const turnRadius = steering.turnRadiusMin + steering.turnRadiusPerSpeed * Math.abs(state.speed);
  state.heading = wrapAngle(state.heading - state.steer * (state.speed / turnRadius) * dt);

  // 5. Move.
  state.x += Math.sin(state.heading) * state.speed * dt;
  state.z += Math.cos(state.heading) * state.speed * dt;

  // 6. Leave anything solid by the shortest way, then slide along it or stop against it.
  pushX = 0;
  pushZ = 0;
  let touched = false;
  const colliders = world.colliders;
  for (let i = 0; i < colliders.length; i++) {
    if (pushOut(state, colliders[i]!)) touched = true;
  }
  if (keepInside(state, world.bounds)) touched = true;
  if (touched) deflect(state, contact);
}

/** A moving circle another thing occupies: the other car, or the camera. */
export interface Body {
  on: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  /** An AI car going for a pass: the car it is passing, and its lane (+1 right, −1 left). */
  chasing?: Body | null;
  lane?: number;
}

/**
 * Pushes the car out of `other`'s circle and takes off only the speed at which the two were
 * closing: a tap from behind matches speeds, a touch side by side costs nothing. The heading
 * does not change and `other` is never moved. Returns whether they overlapped. Given a
 * `contact`, it records the touch there like a solid one.
 */
export function bumpCar(state: CarState, other: Readonly<Body>, contact?: Contact): boolean {
  const reach = other.r + CAR.radius;
  const dx = state.x - other.x;
  const dz = state.z - other.z;
  const distSq = dx * dx + dz * dz;
  if (distSq >= reach * reach) return false;
  const fx = Math.sin(state.heading);
  const fz = Math.cos(state.heading);
  const dist = Math.sqrt(distSq);
  // At the same point there is no way out of its own: leave the way the car faces.
  const nx = dist > 1e-9 ? dx / dist : fx;
  const nz = dist > 1e-9 ? dz / dist : fz;
  state.x = other.x + nx * reach;
  state.z = other.z + nz * reach;
  const vx = fx * state.speed;
  const vz = fz * state.speed;
  const closing = -((vx - other.vx) * nx + (vz - other.vz) * nz);
  if (closing > 0) {
    const along = (vx + closing * nx) * fx + (vz + closing * nz) * fz;
    state.speed = Math.max(-CAR.reverseSpeed, along);
  }
  if (contact) {
    contact.touching = true;
    contact.x = state.x - nx * CAR.radius;
    contact.z = state.z - nz * CAR.radius;
    contact.impact = Math.max(contact.impact, Math.max(0, closing));
    contact.scrape = Math.abs(state.speed);
  }
  return true;
}
