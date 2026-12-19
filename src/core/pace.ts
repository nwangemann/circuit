// The other car's pace rule: it steers the second car round the circuit, gives way to the
// visitor's car and the camera, passes what it can and stops short of what it cannot.
import { CAR, wrapAngle, type Body, type CarInput, type CarState } from './car.ts';
import { aheadFor, steerToward } from './driver.ts';
import { TRACK_HALF_WIDTH, lateralOf, nearestOnTrack, poseAt, trackLength } from './track.ts';

export const PACE = {
  /** Metres from the centre line the car moves to when it passes. */
  offset: 3.2,
  /** Top speed while anything is near the road ahead, m/s. */
  passSpeed: 13,
  /** It looks this far ahead, plus `lookPerSpeed` seconds of its own speed. */
  look: 16,
  lookPerSpeed: 1.4,
  /** And keeps its line until the other is this far behind. */
  behind: 8,
  /** Plus this many seconds of a faster car's gain on it. */
  gainSeconds: 1.5,
  /** Once a blocker is this far behind, it no longer slows for it. */
  past: 2,
  /** It changes line only below `passSpeed` plus this. */
  moveMargin: 3,
  /** Things further than this from the centre line are not on its road. */
  sideReach: 10,
  /** Something off the road moving toward it faster than this (m/s) is driving onto it. */
  entering: 2,
  /** It goes first only if it clears the place this many seconds before the other reaches the road. */
  first: 0.5,
  /** Clear metres between the two circles that count as room to pass. */
  room: 0.9,
  /** With this much clear at the chosen line, it does not slow. */
  ample: 3.5,
  /** Seconds ahead a blocker's sideways motion is read. */
  predict: 1,
  /** A blocker whose place across the road changes by more than this in `predict` is crossing. */
  crossing: 2.5,
  /** How fast the line moves across the road, m/s. */
  offsetRate: 5,
  /** The braking it counts on, m/s², and the gap it stops with, m. */
  brake: 26,
  standoff: 9,
  /** The bend it slows for is read from `bendFrom` to `bendFrom + bendSpan` metres ahead. */
  bendFrom: 4,
  bendSpan: 24,
  /** The share of the bend's radius its turning circle may take, and the slowest a bend makes it. */
  bendFit: 0.6,
  bendFloor: 12,
  /** Within this of the centre line it counts as on it. */
  onLine: 0.3,
  /** Seconds it holds still after touching a car. */
  yield: 0.6,
  /** Stopped this long with nothing in the way: put back on the centre line. */
  stuck: 4,
  /** While the visitor drives faster than this (m/s), pacing applies. */
  drivingAbove: 8,
  /** Ahead of the visitor it holds this speed, so they can catch it. */
  aheadCap: 21,
  /** Within `behindWithin` metres behind the visitor it holds this, so it does not sit on their tail. */
  behindCap: 22,
  behindWithin: 40,
  /** Behind another AI car it counts on this much braking (m/s²) to close to `standoff`. */
  followBrake: 8,
  /** Held back short of something on its line while its chosen line is clear, it edges across at
   * this speed (m/s) until it is `creepGap` metres short of it. */
  creep: 3,
  creepGap: 4,
} as const;

export interface Pace {
  /** The line it is on now, metres right of the centre line. */
  offset: number;
  /** The line it has chosen: 0, +PACE.offset or −PACE.offset. */
  chosen: number;
  yieldLeft: number;
  slowFor: number;
  /** The speed limit pacing gives it (Infinity for none). */
  cap: number;
}

export const createPace = (): Pace => ({
  offset: 0,
  chosen: 0,
  yieldLeft: 0,
  slowFor: 0,
  cap: Infinity,
});

const near = { index: 0, distance: 0, along: 0 };
const aim = { x: 0, z: 0, heading: 0 };

function wrapGap(g: number): number {
  if (g > trackLength / 2) return g - trackLength;
  if (g <= -trackLength / 2) return g + trackLength;
  return g;
}

const LINES = [0, 1, -1] as const;
const NONE: readonly Body[] = [];

/** Every AI car but the `i`th that is on the circuit: the cars it may follow. */
export function leadersFor(i: number, bodies: readonly Body[], out: Body[]): Body[] {
  out.length = 0;
  bodies.forEach((b, j) => {
    if (j !== i && b.on) out.push(b);
  });
  return out;
}

/**
 * One frame of the pace rule: writes the input for an AI car. It passes its `blockers` (the
 * visitor's car, the low camera); it never passes its `leaders` (the other AI cars): the nearest
 * one ahead in its look window caps its speed, so it closes to `standoff` behind and holds there.
 */
export function stepPace(
  pace: Pace,
  car: Readonly<CarState>,
  blockers: readonly Body[],
  dt: number,
  out: CarInput,
  leaders: readonly Body[] = NONE,
): CarInput {
  nearestOnTrack(car.x, car.z, near);
  const along = near.along;
  const mine = lateralOf(car.x, car.z, near);
  poseAt(along, aim);
  const tx = Math.sin(aim.heading);
  const tz = Math.cos(aim.heading);
  const window = PACE.look + PACE.lookPerSpeed * Math.max(0, car.speed);

  // Each line's clear room past every blocker in the window; and whether to brake.
  let clear0 = Infinity;
  let clearR = Infinity;
  let clearL = Infinity;
  let brake = false;
  let brakeGap = Infinity;
  let touching = false;
  let any = false;
  let ahead = false;
  for (const b of blockers) {
    if (!b.on) continue;
    nearestOnTrack(b.x, b.z, near);
    const gap = wrapGap(near.along - along);
    // A faster car close behind keeps it on its line for longer: it does not cut back in front.
    const gaining = Math.max(0, b.vx * tx + b.vz * tz - car.speed);
    if (gap <= -(PACE.behind + PACE.gainSeconds * gaining) || gap >= window) continue;
    const now = lateralOf(b.x, b.z, near);
    nearestOnTrack(b.x + b.vx * PACE.predict, b.z + b.vz * PACE.predict, near);
    const soon = lateralOf(b.x + b.vx * PACE.predict, b.z + b.vz * PACE.predict, near);
    const reach = b.r + CAR.radius;
    let entering = false;
    if (Math.abs(now) > PACE.sideReach) {
      // Off the road. It matters only if it is driving onto the road ahead (out of the garage,
      // say) and would get there first: then every line is taken and the car gives way.
      const toward = (Math.abs(now) - Math.abs(soon)) / PACE.predict;
      if (gap <= 0 || toward < PACE.entering) continue;
      const d = Math.abs(now) - (TRACK_HALF_WIDTH + reach);
      // When it reaches the road's edge if it keeps accelerating as a car does.
      const its = (-toward + Math.sqrt(toward * toward + 2 * CAR.accel * d)) / CAR.accel;
      const mineT = gap / Math.max(car.speed, 1);
      if (mineT + PACE.first < its) continue;
      entering = true;
    }
    any = true;
    if (gap > -PACE.past) ahead = true;
    // A blocker crossing the road takes every line between where it is and where it is going.
    const crossing = Math.abs(soon - now) > PACE.crossing;
    const lo = Math.min(now, soon) - reach;
    const hi = Math.max(now, soon) + reach;
    // Nor does it cross the path of one beside it or behind it to reach a line on its far side.
    const beside = gap < reach;
    const room = (line: number) =>
      entering ||
      (crossing && line > lo && line < hi) ||
      (beside && (mine - now) * (line - now) < 0)
        ? -1
        : Math.min(Math.abs(line - now), Math.abs(line - soon)) - reach;
    clear0 = Math.min(clear0, room(0));
    clearR = Math.min(clearR, room(PACE.offset));
    clearL = Math.min(clearL, room(-PACE.offset));
    if (Math.hypot(b.x - car.x, b.z - car.z) < reach) touching = true;
    if (gap > 0 && room(mine) < 0.5) {
      const closing = Math.max(0, car.speed - (b.vx * tx + b.vz * tz));
      if (gap < (closing * closing) / (2 * PACE.brake) + PACE.standoff) {
        brake = true;
        brakeGap = Math.min(brakeGap, gap);
      }
    }
  }

  // The nearest leader ahead on the road sets a speed: its own along the lap, plus what it can
  // close at `followBrake` down to the standoff gap; inside that gap, less a metre a second a metre.
  let follow = Infinity;
  let nearest = window;
  for (const l of leaders) {
    if (!l.on) continue;
    nearestOnTrack(l.x, l.z, near);
    const gap = wrapGap(near.along - along);
    if (gap <= 0 || gap >= nearest || Math.abs(lateralOf(l.x, l.z, near)) > PACE.sideReach)
      continue;
    nearest = gap;
    const room = gap - PACE.standoff;
    const its = Math.max(0, l.vx * tx + l.vz * tz);
    follow = Math.max(0, room >= 0 ? its + Math.sqrt(2 * PACE.followBrake * room) : its + room);
  }

  // Choose a line: keep the one it has while it has room; else the centre, the right, the left,
  // in that order, the first with room.
  const clearOf = (line: number) => (line === 0 ? clear0 : line > 0 ? clearR : clearL);
  let chosen = pace.chosen;
  if (!any) chosen = 0;
  else if (clearOf(chosen) < PACE.room) {
    let best: number = chosen;
    let found = false;
    for (const s of LINES) {
      const line = s * PACE.offset;
      if (clearOf(line) >= PACE.room) {
        best = line;
        found = true;
        break;
      }
    }
    // None has room: a line that still clears everything is kept (crossing to another could cut
    // across a faster car coming by); else the one with most.
    if (!found && clearOf(chosen) < 0)
      for (const s of LINES) if (clearOf(s * PACE.offset) > clearOf(best)) best = s * PACE.offset;
    chosen = best;
  } else if (chosen !== 0 && clear0 >= PACE.ample) chosen = 0;
  pace.chosen = chosen;
  // It moves off the centre line only once it is slow enough to hold the new line; back at any speed.
  const outward = Math.abs(chosen) > Math.abs(pace.offset) || chosen * pace.offset < 0;
  if (!outward || car.speed <= PACE.passSpeed + PACE.moveMargin) {
    const move = PACE.offsetRate * dt;
    pace.offset += Math.max(-move, Math.min(move, chosen - pace.offset));
  }

  // Steer at the point ahead on the chosen line.
  poseAt(along + aheadFor(car.speed), aim);
  const ax = aim.x - Math.cos(aim.heading) * pace.offset;
  const az = aim.z + Math.sin(aim.heading) * pace.offset;
  out.steer = steerToward(car, ax, az);

  // Speed.
  if (touching) pace.yieldLeft = PACE.yield;
  else pace.yieldLeft = Math.max(0, pace.yieldLeft - dt);
  // Off the centre line it is always at passing speed, so it never takes a bend or a ramp fast and crooked.
  const slow =
    (ahead && clearOf(chosen) < PACE.ample) || Math.abs(pace.offset) > PACE.onLine || chosen !== 0;
  // The bend ahead: the centre line's turn over `bendSpan` metres gives its radius, and the car's
  // own turning circle (CAR.turnRadiusMin + CAR.turnRadiusPerSpeed · speed) has to fit inside it.
  poseAt(along + PACE.bendFrom, aim);
  const h0 = aim.heading;
  poseAt(along + PACE.bendFrom + PACE.bendSpan, aim);
  const turn = Math.abs(wrapAngle(aim.heading - h0));
  const bend =
    turn < 1e-3
      ? Infinity
      : Math.max(
          PACE.bendFloor,
          ((PACE.bendFit * PACE.bendSpan) / turn - CAR.turnRadiusMin) / CAR.turnRadiusPerSpeed,
        );
  const cap = Math.min(pace.cap, bend, follow, slow ? PACE.passSpeed : Infinity);
  // Stopped short of something on its line (from rest on a grid slot, say) with the chosen line
  // clear: it edges across onto that line instead of waiting for good.
  const creep =
    brake && pace.yieldLeft <= 0 && clearOf(chosen) >= PACE.room && brakeGap > PACE.creepGap;
  if (creep) out.throttle = car.speed < PACE.creep ? 1 : car.speed > PACE.creep + 1 ? -1 : 0;
  else if (brake || pace.yieldLeft > 0) out.throttle = car.speed > 0.3 ? -1 : 0;
  else if (car.speed > cap + 4) out.throttle = -1;
  else if (car.speed > cap + 1) out.throttle = -0.4;
  else if (car.speed >= cap) out.throttle = 0;
  else out.throttle = 1;
  return out;
}

/**
 * The speed limit pacing gives the other car (Infinity for none). `g` is its distance ahead of
 * the visitor along the lap, wrapped to half a lap either way.
 */
export function paceCap(
  otherAlong: number,
  visitorAlong: number,
  visitorSpeed: number,
  driving: boolean,
): number {
  if (!driving || visitorSpeed <= PACE.drivingAbove) return Infinity;
  const g = wrapGap(otherAlong - visitorAlong);
  if (g > 0) return PACE.aheadCap;
  if (g >= -PACE.behindWithin) return PACE.behindCap;
  return Infinity;
}
