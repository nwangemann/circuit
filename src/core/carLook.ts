import { CAR } from './car.ts';
import { damp } from './damp.ts';

/**
 * How the car's model moves with the simulation: the front wheels steer, all four wheels spin,
 * the body rolls toward the outside of a turn and pitches with acceleration, bobs a little at
 * speed, and the brake light comes on under braking. Pure maths on the rendered pose; the model
 * (`scene/Car.tsx`) copies these values onto its parts each frame.
 *
 * Frames, as everywhere: heading 0 faces +Z and the car's left is +X. Three's rotations are
 * right-handed, so a positive rotation about x tips the top toward +Z (the nose down), and a
 * positive rotation about z tips the top toward −X (the car's right).
 */
export const CAR_LOOK = {
  /** Front wheel angle at full lock, radians. */
  steerLock: 0.42,
  frontRadius: 0.44,
  rearRadius: 0.5,
  /** Roll at full lock and top speed, radians. */
  rollMax: 0.07,
  /** Pitch per m/s² of acceleration, radians, and its limit. */
  pitchPerAccel: 0.0035,
  pitchMax: 0.05,
  /** How quickly roll and pitch follow, 1/s. */
  lambda: 10,
  /** The bob at top speed: rate in radians a second and depth in metres. */
  bobRate: 14,
  bobDepth: 0.008,
  /** The brake light is lit while braking above this speed, m/s. */
  brakeAbove: 0.5,
} as const;

export interface CarLook {
  /** Front wheels' yaw, radians. */
  wheelYaw: number;
  /** Wheels' spin about their axles, radians, kept in [0, 2π). */
  frontSpin: number;
  rearSpin: number;
  /** Body rotation about z and x, radians, and its lift, metres. */
  roll: number;
  pitch: number;
  bob: number;
  brakeLit: boolean;
  /** The speed seen last step, for the acceleration. */
  lastSpeed: number;
}

export function createCarLook(): CarLook {
  return {
    wheelYaw: 0,
    frontSpin: 0,
    rearSpin: 0,
    roll: 0,
    pitch: 0,
    bob: 0,
    brakeLit: false,
    lastSpeed: 0,
  };
}

/** The part of the car's state this reads. */
export interface LookInput {
  speed: number;
  steer: number;
  throttle: number;
}

const TAU = 2 * Math.PI;
const spin = (a: number) => ((a % TAU) + TAU) % TAU;

/** Braking: asking for less than nothing while still rolling forward. */
export function brakeLit(throttle: number, speed: number): boolean {
  return throttle < 0 && speed > CAR_LOOK.brakeAbove;
}

/**
 * Moves the look on by `dt` seconds. `time` is the scene's clock, for the bob. Under reduced
 * motion the body holds still (no roll, pitch or bob); the wheels still steer and turn, since
 * they show what the car is doing.
 */
export function stepCarLook(
  look: CarLook,
  car: Readonly<LookInput>,
  dt: number,
  time: number,
  reduced: boolean,
): void {
  const pace = Math.min(1, Math.abs(car.speed) / CAR.maxSpeed);
  look.wheelYaw = -car.steer * CAR_LOOK.steerLock;
  look.frontSpin = spin(look.frontSpin + (car.speed * dt) / CAR_LOOK.frontRadius);
  look.rearSpin = spin(look.rearSpin + (car.speed * dt) / CAR_LOOK.rearRadius);
  look.brakeLit = brakeLit(car.throttle, car.speed);

  const accel = dt > 0 ? (car.speed - look.lastSpeed) / dt : 0;
  look.lastSpeed = car.speed;
  if (reduced) {
    look.roll = 0;
    look.pitch = 0;
    look.bob = 0;
    return;
  }
  // Steering right (+) the outside is the car's left (+X): a negative rotation about z.
  const roll = -car.steer * pace * CAR_LOOK.rollMax;
  const pitch = Math.max(
    -CAR_LOOK.pitchMax,
    Math.min(CAR_LOOK.pitchMax, -accel * CAR_LOOK.pitchPerAccel),
  );
  look.roll = damp(look.roll, roll, CAR_LOOK.lambda, dt);
  look.pitch = damp(look.pitch, pitch, CAR_LOOK.lambda, dt);
  look.bob = Math.sin(time * CAR_LOOK.bobRate) * CAR_LOOK.bobDepth * pace;
}
