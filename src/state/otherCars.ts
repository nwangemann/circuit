import { CAR, type Body } from '../core/car.ts';
import type { CarPose } from './carPose.ts';

/** The most AI cars the scene holds; the lists below are this long. */
export const OTHERS_MAX = 4;

const pose = (): CarPose => ({
  x: 0,
  z: 0,
  heading: 0,
  speed: 0,
  steer: 0,
  throttle: 0,
  y: 0,
  ground: 0,
  climb: 0,
  squash: 0,
  boost: 0,
  along: 0,
  airborne: false,
  surface: 'tarmac',
});

/**
 * The AI cars as drawn this frame, and as moving circles the visitor's car is pushed out of.
 * Written by `OtherCars` every frame; the visitor's sim holds `otherBodies` as `Sim.others`. A
 * car not in the scene has its body `on: false`.
 */
export const otherPoses: readonly CarPose[] = Array.from({ length: OTHERS_MAX }, pose);

export const otherBodies: readonly Body[] = Array.from({ length: OTHERS_MAX }, () => ({
  on: false,
  x: 0,
  z: 0,
  vx: 0,
  vz: 0,
  r: CAR.radius,
}));

function chooseCount(): number {
  const query = new URLSearchParams(window.location.search);
  const asked = query.get('others');
  if (asked !== null && /^\d$/.test(asked)) return Math.min(Number(asked), OTHERS_MAX);
  const one = query.get('other');
  if (one === 'on') return OTHERS_MAX;
  if (one === 'off') return 0;
  return navigator.webdriver ? 0 : OTHERS_MAX;
}

/**
 * How many AI cars are in the scene: `?others=0..4`; `?other=on` means 4 and `?other=off` 0;
 * otherwise 4, except in an automated browser, which gets none.
 */
export const OTHERS_COUNT = chooseCount();

/** The index of the AI car in the scene nearest to (x, z), or −1 when none is. Allocates nothing. */
export function nearestOther(x: number, z: number): number {
  let best = -1;
  let bestSq = Infinity;
  for (let i = 0; i < otherBodies.length; i++) {
    const b = otherBodies[i]!;
    if (!b.on) continue;
    const d = (b.x - x) ** 2 + (b.z - z) ** 2;
    if (d < bestSq) {
      bestSq = d;
      best = i;
    }
  }
  return best;
}
