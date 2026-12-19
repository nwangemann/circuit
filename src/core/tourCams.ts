import { poseAt, trackLength, type TrackPose } from './track.ts';

type Triple = [x: number, y: number, z: number];

/** The car, as far as a camera needs it. */
export interface TourCar {
  x: number;
  z: number;
  heading: number;
  y?: number;
}

export interface TourShot {
  /** The share of the lap the shot starts at; a range may wrap past 1. */
  from: number;
  to: number;
  kind: 'chase' | 'close' | 'fixed' | 'crane';
  /** Where on the lap a fixed or crane camera stands (0 to 1). */
  at?: number;
  /** Metres to the right of the direction of travel; negative is left. */
  side?: number;
  height?: number;
  /** Metres to aim ahead of the car along its heading. */
  lead?: number;
  /** A shot that cannot be framed in a tall window: the chase view stands in for it there. */
  chaseOnPhone?: boolean;
}

/** Windows narrower than this (width ÷ height) count as a phone for the tour's cameras. */
export const PHONE_ASPECT = 0.7;

/** The kind of camera a shot uses in a window of this shape. */
export function kindFor(shot: Readonly<TourShot>, aspect: number): TourShot['kind'] {
  return shot.chaseOnPhone && aspect < PHONE_ASPECT ? 'chase' : shot.kind;
}

/**
 * Ten cameras round the lap. A fixed camera stands on the side of the road away from the work it
 * shows, so the car passes between the two; the crane takes the side nearer the field's centre.
 */
export const SHOTS: readonly TourShot[] = [
  { from: 0.955, to: 0.06, kind: 'fixed', at: 0.025, side: -5, height: 0.9, chaseOnPhone: true },
  { from: 0.06, to: 0.21, kind: 'fixed', at: 0.13, side: 9, height: 2.2, chaseOnPhone: true },
  { from: 0.21, to: 0.31, kind: 'close' },
  { from: 0.31, to: 0.37, kind: 'chase' },
  {
    from: 0.37,
    to: 0.47,
    kind: 'crane',
    at: 0.37,
    side: 16,
    height: 14,
    lead: 8,
    chaseOnPhone: true,
  },
  { from: 0.47, to: 0.56, kind: 'fixed', at: 0.52, side: 10, height: 1.6 },
  { from: 0.56, to: 0.66, kind: 'fixed', at: 0.6, side: -8, height: 0.9, chaseOnPhone: true },
  { from: 0.66, to: 0.78, kind: 'chase' },
  { from: 0.78, to: 0.86, kind: 'fixed', at: 0.825, side: 7, height: 0.6, chaseOnPhone: true },
  { from: 0.86, to: 0.955, kind: 'fixed', at: 0.9, side: -12, height: 2, chaseOnPhone: true },
];

/** The index of the shot whose range holds `along01`. */
export function shotAt(along01: number): number {
  const a = ((along01 % 1) + 1) % 1;
  for (let i = 0; i < SHOTS.length; i++) {
    const s = SHOTS[i]!;
    if (s.from <= s.to ? a >= s.from && a < s.to : a >= s.from || a < s.to) return i;
  }
  return 0;
}

const CLOSE_IN = 0.3;
const CLOSE_DOWN = 0.25;
const AIM_HEIGHT = 0.8;

const scratch: TrackPose = { x: 0, z: 0, heading: 0 };

/** A point `side` metres right of the centre line `metres` along the lap, `height` up. */
function standAt(metres: number, side: number, height: number, out: Triple): void {
  const m = ((metres % trackLength) + trackLength) % trackLength;
  poseAt(m, scratch);
  out[0] = scratch.x - Math.cos(scratch.heading) * side;
  out[1] = height;
  out[2] = scratch.z + Math.sin(scratch.heading) * side;
}

function lookAtCar(car: TourCar, lead: number, out: Triple): void {
  out[0] = car.x + Math.sin(car.heading) * lead;
  out[1] = (car.y ?? 0) + AIM_HEIGHT;
  out[2] = car.z + Math.cos(car.heading) * lead;
}

/**
 * Writes the pose of a `fixed`, `crane` or `close` shot. For `close`, `outPosition` and
 * `outTarget` hold the chase camera's pose on entry and are moved nearer the car and lower.
 * Allocates nothing.
 */
export function tourCamera(
  shot: Readonly<TourShot>,
  car: Readonly<TourCar>,
  _aspect: number,
  outPosition: Triple,
  outTarget: Triple,
): void {
  if (shot.kind === 'close') {
    const carY = (car.y ?? 0) + AIM_HEIGHT;
    outPosition[0] += (car.x - outPosition[0]) * CLOSE_IN;
    outPosition[1] = (outPosition[1] + (carY - outPosition[1]) * CLOSE_IN) * (1 - CLOSE_DOWN);
    outPosition[2] += (car.z - outPosition[2]) * CLOSE_IN;
    return;
  }
  if (shot.kind === 'chase') return;
  standAt((shot.at ?? 0) * trackLength, shot.side ?? 0, shot.height ?? 0, outPosition);
  lookAtCar(car, shot.lead ?? 0, outTarget);
}

/** The low side camera of the jump shot, for a ramp whose lip is `rampAlong01` round the lap. */
export function rampCamera(
  rampAlong01: number,
  car: Readonly<TourCar>,
  outPosition: Triple,
  outTarget: Triple,
): void {
  standAt(rampAlong01 * trackLength + 8, 7, 0.6, outPosition);
  lookAtCar(car, 0, outTarget);
}

/** The idle landing: after `after` seconds without input, a trackside camera every `hold` s. */
export const IDLE = { after: 25, hold: 6 } as const;

const IDLE_SHOTS: readonly TourShot[] = SHOTS.filter(
  (s) => s.kind === 'fixed' || s.kind === 'crane',
);

/** The trackside shot (`fixed` or `crane`, never `chase` or `close`) for `time` seconds in. */
export function idleShot(time: number): TourShot {
  const n = Math.floor(Math.max(time, 0) / IDLE.hold) % IDLE_SHOTS.length;
  return IDLE_SHOTS[n]!;
}
