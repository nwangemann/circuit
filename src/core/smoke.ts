import type { Contact } from './car.ts';
import { seededRandom } from './sky.ts';

/**
 * The pale smoke where the car touches a wall: a burst for a hit, a thin trail while it scrapes.
 * A fixed pool of particles in typed arrays made once; a step writes into them in place, so a
 * frame allocates nothing. Positions are world metres. Fed each frame from `sim.contact`.
 */

export interface SmokeParams {
  count: number;
  /** A hit above this many metres a second into the wall gives a burst. */
  hitAbove: number;
  /** The most particles one hit gives. */
  hitMax: number;
  /** A scrape faster than this leaves a trail, one particle every `scrapeEvery` seconds. */
  scrapeAbove: number;
  scrapeEvery: number;
  /** A particle starts this high, within `jitter` of the contact point in x and z. */
  height: number;
  jitter: number;
  /** Rising speed, metres a second. */
  minRise: number;
  maxRise: number;
  /** The share of the car's velocity a particle keeps, and its sideways drift, m/s. */
  carry: number;
  sideways: number;
  /** Seconds from start to gone. */
  minLife: number;
  maxLife: number;
  /** Metres across at the start and at the end of a life. */
  startSize: number;
  endSize: number;
  /** Opacity at the start of a life; it falls to 0 at the end. */
  opacity: number;
  /** Under reduced motion a hit shows one still puff instead. */
  puffSize: number;
  puffLife: number;
}

export const SMOKE: Readonly<SmokeParams> = {
  count: 64,
  hitAbove: 2,
  hitMax: 16,
  scrapeAbove: 3,
  scrapeEvery: 1 / 30,
  height: 0.4,
  jitter: 0.3,
  minRise: 1.2,
  maxRise: 2,
  carry: 0.15,
  sideways: 1,
  minLife: 0.5,
  maxLife: 0.8,
  startSize: 0.5,
  endSize: 1.6,
  opacity: 0.7,
  puffSize: 1.2,
  puffLife: 0.4,
};

export interface Smoke {
  readonly count: number;
  /** xyz per particle. */
  readonly positions: Float32Array;
  /** Metres a second, xyz per particle. */
  readonly velocities: Float32Array;
  /** Metres across now, and at the start and end of the life. */
  readonly sizes: Float32Array;
  readonly sizeFrom: Float32Array;
  readonly sizeTo: Float32Array;
  /** Opacity now, 0 when gone. */
  readonly fade: Float32Array;
  /** Seconds since each particle started, and how long it lasts; a life of 0 is a free slot. */
  readonly ages: Float32Array;
  readonly lives: Float32Array;
  /** Seconds of scraping not yet turned into particles. */
  scrapeTime: number;
  readonly random: () => number;
}

/** The car as the smoke needs it: its heading (0 faces +Z) and speed along it. */
export interface SmokeCar {
  heading: number;
  speed: number;
}

export function createSmoke(p: SmokeParams = SMOKE, seed = 1): Smoke {
  return {
    count: p.count,
    positions: new Float32Array(p.count * 3),
    velocities: new Float32Array(p.count * 3),
    sizes: new Float32Array(p.count),
    sizeFrom: new Float32Array(p.count),
    sizeTo: new Float32Array(p.count),
    fade: new Float32Array(p.count),
    ages: new Float32Array(p.count),
    lives: new Float32Array(p.count),
    scrapeTime: 0,
    random: seededRandom(seed),
  };
}

/** How many particles are alive. */
export function liveSmoke(s: Smoke): number {
  let n = 0;
  for (let i = 0; i < s.count; i++) if (s.lives[i]! > 0) n++;
  return n;
}

/** A free slot, or the oldest particle when all are alive. */
function freeSlot(s: Smoke): number {
  let oldest = 0;
  for (let i = 0; i < s.count; i++) {
    if (s.lives[i] === 0) return i;
    if (s.ages[i]! > s.ages[oldest]!) oldest = i;
  }
  return oldest;
}

function kill(s: Smoke, i: number): void {
  s.lives[i] = 0;
  s.ages[i] = 0;
  s.fade[i] = 0;
  s.sizes[i] = 0;
}

/** Starts a moving particle at the contact point. */
function spawn(
  s: Smoke,
  contact: Readonly<Contact>,
  car: Readonly<SmokeCar>,
  p: SmokeParams,
): void {
  const i = freeSlot(s);
  const sin = Math.sin(car.heading);
  const cos = Math.cos(car.heading);
  const side = p.sideways * (2 * s.random() - 1);
  s.positions[i * 3] = contact.x + p.jitter * (2 * s.random() - 1);
  s.positions[i * 3 + 1] = p.height;
  s.positions[i * 3 + 2] = contact.z + p.jitter * (2 * s.random() - 1);
  // Along the heading is (sin, cos); across it is (cos, −sin).
  s.velocities[i * 3] = p.carry * car.speed * sin + side * cos;
  s.velocities[i * 3 + 1] = p.minRise + (p.maxRise - p.minRise) * s.random();
  s.velocities[i * 3 + 2] = p.carry * car.speed * cos - side * sin;
  s.sizeFrom[i] = p.startSize;
  s.sizeTo[i] = p.endSize;
  s.sizes[i] = p.startSize;
  s.lives[i] = p.minLife + (p.maxLife - p.minLife) * s.random();
  s.ages[i] = 0;
  s.fade[i] = p.opacity;
}

/** Starts the one still puff a hit shows under reduced motion. */
function puff(s: Smoke, contact: Readonly<Contact>, p: SmokeParams): void {
  const i = freeSlot(s);
  s.positions[i * 3] = contact.x;
  s.positions[i * 3 + 1] = p.height;
  s.positions[i * 3 + 2] = contact.z;
  s.velocities[i * 3] = 0;
  s.velocities[i * 3 + 1] = 0;
  s.velocities[i * 3 + 2] = 0;
  s.sizeFrom[i] = p.puffSize;
  s.sizeTo[i] = p.puffSize;
  s.sizes[i] = p.puffSize;
  s.lives[i] = p.puffLife;
  s.ages[i] = 0;
  s.fade[i] = p.opacity;
}

/**
 * Moves every particle on by `dt` seconds and retires those past their life, then starts new
 * ones for this frame's `contact`. `still` is reduced motion: a hit gives one still puff and a
 * scrape gives nothing.
 */
export function stepSmoke(
  s: Smoke,
  contact: Readonly<Contact>,
  car: Readonly<SmokeCar>,
  dt: number,
  still = false,
  p: SmokeParams = SMOKE,
): void {
  if (!(dt > 0)) return;
  for (let i = 0; i < s.count; i++) {
    const life = s.lives[i]!;
    if (life === 0) continue;
    const age = s.ages[i]! + dt;
    if (age >= life) {
      kill(s, i);
      continue;
    }
    s.ages[i] = age;
    s.positions[i * 3] = s.positions[i * 3]! + s.velocities[i * 3]! * dt;
    s.positions[i * 3 + 1] = s.positions[i * 3 + 1]! + s.velocities[i * 3 + 1]! * dt;
    s.positions[i * 3 + 2] = s.positions[i * 3 + 2]! + s.velocities[i * 3 + 2]! * dt;
    const t = age / life;
    s.fade[i] = p.opacity * (1 - t);
    s.sizes[i] = s.sizeFrom[i]! + (s.sizeTo[i]! - s.sizeFrom[i]!) * t;
  }

  if (!contact.touching) {
    s.scrapeTime = 0;
    return;
  }
  if (contact.impact > p.hitAbove) {
    s.scrapeTime = 0;
    if (still) puff(s, contact, p);
    else {
      const n = Math.min(p.hitMax, Math.round(contact.impact));
      for (let k = 0; k < n; k++) spawn(s, contact, car, p);
    }
    return;
  }
  if (still || contact.scrape <= p.scrapeAbove) {
    s.scrapeTime = 0;
    return;
  }
  s.scrapeTime += dt;
  while (s.scrapeTime >= p.scrapeEvery - 1e-9) {
    spawn(s, contact, car, p);
    s.scrapeTime -= p.scrapeEvery;
  }
}

/**
 * Dust from the rear wheels on grass: the same particles as the smoke with gentler numbers.
 * There is no hit, only a trail while the car is on grass faster than `scrapeAbove`.
 */
export const DUST: Readonly<SmokeParams> = {
  count: 48,
  hitAbove: Infinity,
  hitMax: 0,
  scrapeAbove: 4,
  scrapeEvery: 1 / 24,
  height: 0.25,
  jitter: 0.5,
  minRise: 0.4,
  maxRise: 0.9,
  carry: 0.1,
  sideways: 0.8,
  minLife: 0.4,
  maxLife: 0.7,
  startSize: 0.35,
  endSize: 1.1,
  opacity: 0.45,
  puffSize: 0,
  puffLife: 0,
};

/** How far behind the car's centre its rear axle is, metres: where the dust starts. */
export const DUST_BEHIND = 1.3;

/** The car as the dust needs it. */
export interface DustCar extends SmokeCar {
  x: number;
  z: number;
}

/**
 * Fills `out` with this frame's source of dust, in the shape the smoke takes a contact in: at
 * the rear axle while the car is on grass, with its speed as the "scrape". Off the grass there
 * is none. Returns `out`; allocates nothing.
 */
export function dustSource(out: Contact, car: Readonly<DustCar>, onGrass: boolean): Contact {
  out.touching = onGrass;
  out.x = car.x - Math.sin(car.heading) * DUST_BEHIND;
  out.z = car.z - Math.cos(car.heading) * DUST_BEHIND;
  out.impact = 0;
  out.scrape = onGrass ? Math.abs(car.speed) : 0;
  return out;
}
