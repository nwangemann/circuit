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
}

export const carPose: CarPose = { x: 0, z: 0, heading: 0, speed: 0, steer: 0, throttle: 0 };
