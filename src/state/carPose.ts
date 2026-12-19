/**
 * The car as drawn this frame. One plain mutable object: the `Driver` writes it every frame from
 * the simulation, and per-frame code (the camera, later the car's model and smoke) reads it.
 * Not React state, and nothing subscribes to it.
 */
export interface CarPose {
  x: number;
  z: number;
  heading: number;
  /** Metres a second along the heading; negative in reverse. */
  speed: number;
  /** Where the wheel is, −1 to 1; +1 is full right. */
  steer: number;
  /** What the driver asks for, −1 to 1. */
  throttle: number;
  /** The wheels' height over flat ground, metres: on the ramp, or in the air after it. */
  y: number;
  /** The height of the ground under the car: the ramp's surface, or 0. */
  ground: number;
  /** How steeply the car climbs (positive) or falls, as rise over run. */
  climb: number;
  /** The body's squash after a landing, as a share of its height. */
  squash: number;
  /** How strongly a boost shows, 0 to 1. */
  boost: number;
  /** How far round the lap the car is, 0 to 1, from the start line. */
  along: number;
  /** True while the car is off the ground after a ramp. */
  airborne: boolean;
  /** What the wheels are on. */
  surface: 'tarmac' | 'grass';
}

export const carPose: CarPose = {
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
};
