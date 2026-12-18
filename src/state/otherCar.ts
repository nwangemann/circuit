import { CAR, type Body } from '../core/car.ts';
import type { CarPose } from './carPose.ts';

/**
 * The other car as drawn this frame, and as a moving circle the visitor's car is pushed out of.
 * Written by `OtherCar` every frame; the visitor's sim holds `otherBody` as `Sim.other`.
 */
export const otherPose: CarPose = {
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
};

export const otherBody: Body = { on: false, x: 0, z: 0, vx: 0, vz: 0, r: CAR.radius };

function chooseOn(): boolean {
  const asked = new URLSearchParams(window.location.search).get('other');
  if (asked === 'on') return true;
  if (asked === 'off') return false;
  return !navigator.webdriver;
}

/** Whether the other car is in the scene: `?other=on` or `?other=off`, else on except in an automated browser. */
export const OTHER_ON = chooseOn();
