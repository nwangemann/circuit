/**
 * The cartoon reaction when the two cars touch: the body squashes and springs back, hops,
 * wobbles away from the side that was hit, and stars show. A star bursts at the touch with four
 * small ones flung from it, and after a hard touch three stars circle the driver's helmet. Pure
 * timing and shape; `scene/Car.tsx` copies the shape onto the body and `scene/BonkStars.tsx`
 * draws the stars. Fed from `sim.bump`, the frame's car-to-car touches.
 *
 * Frames as in `core/carLook.ts`: heading 0 faces +Z and the car's left is +X; a positive roll
 * tips the top toward the car's right and a positive pitch tips the nose down.
 */
export const BONK = {
  /** A touch closing faster than this, m/s, gives a reaction; `full` gives the whole of it. */
  above: 0.6,
  full: 8,
  /** Seconds before a fresh touch can start the reaction again, unless it is harder. */
  again: 0.3,
  /** Seconds from the touch to still. */
  length: 1.6,
  /** The squash: the share of the body's height lost at once, its spring (rad/s) and decay (1/s). */
  squash: 0.24,
  springRate: 17,
  springDecay: 4.5,
  /** The body widens by this share of what it loses in height. */
  widen: 0.5,
  /** The hop: metres, and seconds up and down. */
  hop: 0.32,
  hopTime: 0.34,
  /** The wobble, radians, its rate (rad/s) and decay (1/s); the yaw shake is a share of it. */
  wobble: 0.2,
  wobbleRate: 21,
  wobbleDecay: 4,
  shake: 0.45,
  /** The burst at the touch: metres across at its widest, seconds, and height. */
  burstSize: 1.5,
  burstTime: 0.38,
  burstHeight: 0.7,
  /** The flung sparks: how many, m/s out and up, gravity, metres across, seconds. */
  sparks: 4,
  sparkSpeed: 4.5,
  sparkUp: 3.5,
  gravity: 12,
  sparkSize: 0.42,
  sparkTime: 0.55,
  /** The stars round the helmet: from this strength, how many, when, metres, rad/s. */
  dizzyFrom: 0.4,
  dizzy: 3,
  dizzyStart: 0.12,
  dizzyTime: 1.45,
  dizzyRadius: 0.48,
  dizzyHeight: 1.5,
  dizzyRate: 7,
  dizzySize: 0.34,
  /** Where the helmet is along the car, metres ahead of its centre. */
  helmetAhead: 0.15,
  /** Turns a second each star spins. */
  spin: 1.2,
} as const;

/** One car's reaction. */
export interface Bonk {
  /** Seconds since the touch; at or past `BONK.length` it is still. */
  age: number;
  /** 0 to 1, from how fast the cars closed. */
  strength: number;
  /** Where the touch came from in the car's own frame, a unit vector: +left, +ahead. */
  left: number;
  ahead: number;
  /** The touching point, world metres, and whether this car draws the burst there. */
  x: number;
  z: number;
  burst: boolean;
}

export function createBonk(): Bonk {
  return { age: Infinity, strength: 0, left: 0, ahead: 0, x: 0, z: 0, burst: false };
}

/** The car as the reaction needs it. */
export interface BonkCar {
  x: number;
  z: number;
  heading: number;
  /** The wheels' height over flat ground. */
  y: number;
}

/**
 * Starts the reaction for a touch at (x, z) closing at `impact` m/s. A touch below `above` gives
 * none, and a touch soon after the last one only restarts it when harder. Returns whether it
 * started.
 */
export function startBonk(
  b: Bonk,
  impact: number,
  car: Readonly<BonkCar>,
  x: number,
  z: number,
  burst: boolean,
): boolean {
  if (!(impact > BONK.above)) return false;
  const strength = Math.min(1, impact / BONK.full);
  if (b.age < BONK.again && strength <= b.strength) return false;
  const dx = x - car.x;
  const dz = z - car.z;
  const sin = Math.sin(car.heading);
  const cos = Math.cos(car.heading);
  // Left is (cos, −sin); ahead is (sin, cos).
  const left = dx * cos - dz * sin;
  const ahead = dx * sin + dz * cos;
  const d = Math.hypot(left, ahead);
  b.left = d > 1e-9 ? left / d : 0;
  b.ahead = d > 1e-9 ? ahead / d : -1;
  b.age = 0;
  b.strength = strength;
  b.x = x;
  b.z = z;
  b.burst = burst;
  return true;
}

export function stepBonk(b: Bonk, dt: number): void {
  if (dt > 0 && b.age < BONK.length) b.age += dt;
}

/** What the body does this frame. */
export interface BonkShape {
  /** Share of height lost (negative: stretched taller), and share widened. */
  squash: number;
  widen: number;
  /** Metres up. */
  hop: number;
  /** Radians, added to the body's own. */
  roll: number;
  pitch: number;
  yaw: number;
}

export function createBonkShape(): BonkShape {
  return { squash: 0, widen: 0, hop: 0, roll: 0, pitch: 0, yaw: 0 };
}

/** Fills `out` with the body's shape at the reaction's age; still when over or under `still`. */
export function bonkShape(b: Readonly<Bonk>, out: BonkShape, still = false): BonkShape {
  const t = b.age;
  if (still || !(t < BONK.length)) {
    out.squash = out.widen = out.hop = out.roll = out.pitch = out.yaw = 0;
    return out;
  }
  const k = b.strength;
  const spring = BONK.squash * k * Math.exp(-BONK.springDecay * t) * Math.cos(BONK.springRate * t);
  out.squash = spring;
  out.widen = BONK.widen * spring;
  out.hop = t < BONK.hopTime ? BONK.hop * k * Math.sin((Math.PI * t) / BONK.hopTime) : 0;
  const fade = BONK.wobble * k * Math.exp(-BONK.wobbleDecay * t);
  const w = fade * Math.sin(BONK.wobbleRate * t);
  // Away from the touch: hit on the left, the top tips right; hit from behind, the nose dips.
  out.roll = w * b.left;
  out.pitch = -w * b.ahead;
  out.yaw = BONK.shake * fade * Math.sin(1.3 * BONK.wobbleRate * t);
  return out;
}

/** Points each car's reaction draws: the burst, the sparks, the stars round the helmet. */
export const STARS_PER_CAR = 1 + BONK.sparks + BONK.dizzy;

/** The stars as drawn: world positions, metres across, opacity (0: not drawn), and spin. */
export interface StarPoints {
  readonly positions: Float32Array;
  readonly sizes: Float32Array;
  readonly fade: Float32Array;
  readonly spin: Float32Array;
}

export function createStarPoints(count: number): StarPoints {
  return {
    positions: new Float32Array(count * 3),
    sizes: new Float32Array(count),
    fade: new Float32Array(count),
    spin: new Float32Array(count),
  };
}

function put(
  out: StarPoints,
  i: number,
  x: number,
  y: number,
  z: number,
  size: number,
  fade: number,
  spin: number,
): void {
  out.positions[i * 3] = x;
  out.positions[i * 3 + 1] = y;
  out.positions[i * 3 + 2] = z;
  out.sizes[i] = size;
  out.fade[i] = fade;
  out.spin[i] = spin;
}

/**
 * Writes one car's stars into `out` from point `first` on (`STARS_PER_CAR` of them). Stars not
 * showing get an opacity of 0. Allocates nothing.
 */
export function writeStars(
  b: Readonly<Bonk>,
  car: Readonly<BonkCar>,
  out: StarPoints,
  first: number,
  still = false,
): void {
  for (let i = 0; i < STARS_PER_CAR; i++) out.fade[first + i] = 0;
  const t = b.age;
  if (still || !(t < BONK.length)) return;
  const k = b.strength;
  const turn = 2 * Math.PI * BONK.spin * t;

  if (b.burst && t < BONK.burstTime) {
    // Pops out past its size, then shrinks away.
    const u = t / BONK.burstTime;
    const pop = u < 0.3 ? 1.15 * Math.sin((u / 0.3) * (Math.PI / 2)) : 1.15 * (1 - (u - 0.3) / 0.7);
    const size = BONK.burstSize * (0.55 + 0.45 * k) * pop;
    put(out, first, b.x, BONK.burstHeight, b.z, size, 1, 0.4 * turn);
  }
  if (b.burst && t < BONK.sparkTime) {
    const u = t / BONK.sparkTime;
    for (let s = 0; s < BONK.sparks; s++) {
      const a = (s + 0.5) * ((2 * Math.PI) / BONK.sparks);
      const speed = BONK.sparkSpeed * (0.6 + 0.4 * k);
      const y = BONK.burstHeight + BONK.sparkUp * t - 0.5 * BONK.gravity * t * t;
      put(
        out,
        first + 1 + s,
        b.x + Math.cos(a) * speed * t,
        Math.max(0.1, y),
        b.z + Math.sin(a) * speed * t,
        BONK.sparkSize,
        1 - u * u,
        turn + s,
      );
    }
  }
  const d = t - BONK.dizzyStart;
  if (k >= BONK.dizzyFrom && d > 0 && d < BONK.dizzyTime) {
    const fade = Math.min(1, d / 0.12, (BONK.dizzyTime - d) / 0.35);
    const hx = car.x + Math.sin(car.heading) * BONK.helmetAhead;
    const hz = car.z + Math.cos(car.heading) * BONK.helmetAhead;
    for (let s = 0; s < BONK.dizzy; s++) {
      const a = BONK.dizzyRate * d + s * ((2 * Math.PI) / BONK.dizzy);
      put(
        out,
        first + 1 + BONK.sparks + s,
        hx + Math.cos(a) * BONK.dizzyRadius,
        car.y + BONK.dizzyHeight + 0.06 * Math.sin(2 * a),
        hz + Math.sin(a) * BONK.dizzyRadius,
        BONK.dizzySize,
        fade,
        turn,
      );
    }
  }
}
