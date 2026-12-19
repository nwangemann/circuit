// The AI cars' pace rule: each drives the fast line round the circuit while nothing is near and
// races the other AI cars, splitting into two lanes to pass; it gives way to the visitor's car and
// the camera, passes what it can and stops short of what it cannot.
import { CAR, wrapAngle, type Body, type CarInput, type CarState } from './car.ts';
import { aheadFor, steerToward } from './driver.ts';
import { JUMP_ATS } from './layout.ts';
import { fastLineAt } from './lines.ts';
import { EVEN, type Traits } from './traits.ts';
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
  /** Seconds the blend between the fast line and the chosen line takes, either way. */
  splitTime: 0.8,
  /** Racing, the blend takes this long, eased in and out, so the car does not swing wide. */
  raceSplitTime: 1.4,
  /** Far off the line it drives (from a grid slot, say), it closes on it at most this many metres
   * sideways per metre ahead, so it does not cross the road steeply and run wide past it. */
  joinSlope: 0.15,
  /** Further than this off the line it drives, it is at passing speed until it is back on it. */
  /** Off the fast line (from a grid slot, or after blending off it) it reaches each ramp's lip,
   * `joinBefore` metres early, at passing speed, below a jump's take-off speed, until it is within
   * `joinGap` metres of the line and `joinAngle` radians of its heading: crooked over a ramp at
   * speed, it would fly off the road, where it cannot steer. */
  joinGap: 0.5,
  joinAngle: 0.08,
  joinBefore: 10,
  /** Racing in a lane, it counts as lined up within these: a lane is never far from straight. */
  raceJoinGap: 1,
  raceJoinAngle: 0.1,
  /** The braking it counts on, m/s², and the gap it stops with, m. */
  brake: 26,
  standoff: 9,
  /** The bend it slows for is read from `bendFrom` to `bendFrom + bendSpan` metres ahead. */
  bendFrom: 4,
  bendSpan: 24,
  /** The share of the bend's radius its turning circle may take, and the slowest a bend makes it. */
  bendFit: 0.6,
  bendFloor: 12,
  /** It also reads bends every `bendStep` metres further on, up to `bendReach`, and slows for
   * them in time, counting on `bendBrake` m/s² of braking. */
  bendStep: 8,
  bendReach: 40,
  bendBrake: 16,
  /** Within this of the centre line it counts as on it. */
  onLine: 0.3,
  /** Seconds it holds still after touching a car. */
  yield: 0.6,
  /** Stopped this long with nothing in the way: put back on the centre line. */
  stuck: 4,
  /** While the visitor drives faster than this (m/s), pacing applies. */
  drivingAbove: 8,
  /** Within `aheadWithin` metres ahead of the visitor it holds this speed, so they can catch it.
   * Further on it is free: the gap wraps at half a lap, so a car far behind reads as ahead. */
  aheadCap: 21,
  aheadWithin: 150,
  /** Within `behindWithin` metres behind the visitor it holds this, so it does not sit on their tail. */
  behindCap: 22,
  behindWithin: 40,
  /** Behind another AI car it counts on this much braking (m/s²) to close to `standoff`. */
  followBrake: 8,
  /** Behind another AI car it also keeps this many seconds of its own speed beyond `standoff`:
   * leaders brake hard for the bends ahead, and a fixed gap shrinks to nothing as both slow. */
  followTime: 0.35,
  /** Held back short of something on its line while its chosen line is clear, it edges across at
   * this speed (m/s) until it is `creepGap` metres short of it. */
  creep: 3,
  creepGap: 4,
  /** Racing another AI car. It goes for a pass when closing faster than `attackClose` m/s, or
   * after following for `attackAfter` seconds, with the car ahead within `attackGap` metres beyond
   * its follow gap, and not within `attackLip` metres of a ramp's lip. */
  attackClose: 1.5,
  attackAfter: 3,
  attackGap: 8,
  attackLip: 40,
  /** A car ahead whose path keeps this much clear of its own, beyond the two circles, is not
   * followed. */
  sideRoom: 0.8,
  /** Seconds ahead another AI car's place across the road is read. */
  lean: 0.5,
  /** A car going for a pass on it from no further back than this takes the other lane and holds it. */
  defendBehind: 25,
  /** The pass is done once the other car is this far behind; the defence once it is this far ahead. */
  clearBehind: 8,
  clearAhead: 4,
  /** Not alongside this many seconds after going for it, and no longer gaining: it drops back. */
  giveUp: 5,
  /** Alongside (within `beside` metres along the lap) for `besideMax` seconds and gaining no more
   * than `besideGain` m/s: it drops back. */
  beside: 5,
  besideMax: 2,
  besideGain: 0.5,
  /** It takes the inside of a bend that turns more than `bendTurn` radians within `bendAhead`
   * metres; with none, the lane with more room past the car ahead. */
  bendAhead: 80,
  bendTurn: 0.3,
  /** Seconds before it goes for another pass after one ends. */
  cool: 2,
  /** After dropping back from a pass that failed: a train of cars does not keep trying. */
  coolAfterBack: 2,
  /** Going for a pass, it first closes to `stalkGap` metres on the fast line, and pulls out into
   * its lane within `pullGap`; not there within `stalkMax` seconds, it gives up. */
  stalkGap: 5,
  pullGap: 7,
  stalkMax: 12,
  /** Each failed pass in a row on the same car multiplies that by this, up to `coolMax`. */
  coolGrow: 3,
  coolMax: 18,
} as const;

/** Free on the fast line; going for a pass; holding its lane while passed; dropping back. */
export type Role = 'free' | 'attack' | 'defend' | 'back';

export interface Pace {
  /** The line it has chosen, metres right of the centre line, eased toward `chosen`. */
  offset: number;
  /** The line it has chosen: 0, +PACE.offset or −PACE.offset. */
  chosen: number;
  /**
   * The blend from the fast line (0) to the chosen line (1). It drives the fast line while
   * nothing is near and blends onto the chosen line when something is.
   */
  split: number;
  /** Whether it is on the fast line and lined up with it; until then it is at passing speed. */
  joined: boolean;
  yieldLeft: number;
  slowFor: number;
  /** The speed limit pacing gives it (Infinity for none). */
  cap: number;
  /** Its cornering and braking (`core/traits.ts`); its top speed is the sim's `topScale`. */
  traits: Readonly<Traits>;
  /** Racing the other AI cars: its role, the car it races and the lane it took (+1 right, −1 left). */
  role: Role;
  rival: Body | null;
  side: number;
  /** Seconds it has followed the car ahead; in the current pass; before it may go for another. */
  held: number;
  attackFor: number;
  cool: number;
  /** Seconds it has run alongside the car it is passing. */
  besideFor: number;
  /** A race has ended and it is blending straight from its lane back to the fast line. */
  returning: boolean;
  /** Failed passes in a row on `lastRival`: each makes the next wait longer. */
  tries: number;
  /** Going for a pass: whether it has pulled out of the car ahead's wake into its lane, and for how long. */
  out: boolean;
  outFor: number;
  lastRival: Body | null;
}

export const createPace = (traits: Readonly<Traits> = EVEN): Pace => ({
  offset: 0,
  chosen: 0,
  split: 0,
  joined: false,
  yieldLeft: 0,
  slowFor: 0,
  cap: Infinity,
  traits,
  role: 'free',
  rival: null,
  side: 0,
  held: 0,
  attackFor: 0,
  cool: 0,
  besideFor: 0,
  returning: false,
  tries: 0,
  out: false,
  outFor: 0,
  lastRival: null,
});

const near = { index: 0, distance: 0, along: 0 };
const there = { index: 0, distance: 0, along: 0 };
const aim = { x: 0, z: 0, heading: 0 };

/** The line's heading every `bendStep` metres ahead, reused each frame. */
const headings: number[] = [];
const pointsX: number[] = [];
const pointsZ: number[] = [];

/** The point on the line it will drive at `s`, reached in `t` seconds: the move across the road
 * and the blend go on meanwhile at their own rates, and `off` metres off the line now, `d` metres
 * back, it closes on it. */
function planned(
  pace: Readonly<Pace>,
  s: number,
  t: number,
  splitTo: number,
  splitRate: number,
  moves: boolean,
  off: number,
  d: number,
  out: { x: number; z: number; heading: number },
) {
  const m = moves ? PACE.offsetRate * t : 0;
  const o = pace.offset + Math.max(-m, Math.min(m, pace.chosen - pace.offset));
  const e = splitRate * t;
  const k = pace.split + Math.max(-e, Math.min(e, splitTo - pace.split));
  const f = fastLineAt(s);
  // Off the line now, it closes on it at `joinSlope` across per metre ahead.
  const rest = Math.sign(off) * Math.max(0, Math.abs(off) - PACE.joinSlope * d);
  const lat = f + (o - f) * k * k * (3 - 2 * k) + rest;
  poseAt(s, out);
  out.x -= Math.cos(out.heading) * lat;
  out.z += Math.sin(out.heading) * lat;
  return out;
}

/** The line it drives, metres right of the centre line, at `s` along the lap. */
const lineAt = (pace: Readonly<Pace>, s: number) =>
  fastLineAt(s) + (pace.offset - fastLineAt(s)) * pace.split * pace.split * (3 - 2 * pace.split);

/** The heading of the line it drives at `s`: from a metre before to a metre after. */
function lineHeading(pace: Readonly<Pace>, s: number): number {
  poseAt(s - 1, aim);
  let o = lineAt(pace, s - 1);
  const x0 = aim.x - Math.cos(aim.heading) * o;
  const z0 = aim.z + Math.sin(aim.heading) * o;
  poseAt(s + 1, aim);
  o = lineAt(pace, s + 1);
  return Math.atan2(aim.x - Math.cos(aim.heading) * o - x0, aim.z + Math.sin(aim.heading) * o - z0);
}

/** Metres along the lap from `s` to the next ramp's lip ahead. */
function toLip(s: number): number {
  let least = Infinity;
  for (const at of JUMP_ATS) {
    const d = (((at * trackLength - s) % trackLength) + trackLength) % trackLength;
    least = Math.min(least, d);
  }
  return least;
}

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
  self?: Body,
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
      if (gap < (closing * closing) / (2 * PACE.brake * pace.traits.brake) + PACE.standoff) {
        brake = true;
        brakeGap = Math.min(brakeGap, gap);
      }
    }
  }

  // The other AI cars. Each one ahead whose path crosses its own sets a speed: its own along the
  // lap, plus what it can close at `followBrake` down to the follow gap; inside that gap, less a
  // metre a second a metre. The nearest ahead may be raced; the nearest close behind defended.
  let follow = Infinity;
  let front: Body | null = null;
  let frontGap = window;
  let frontLat = 0;
  let frontClosing = 0;
  let rivalClosing = 0;
  let rear: Body | null = null;
  let rearGap = -PACE.defendBehind;
  let rivalGap = NaN;
  for (const l of leaders) {
    if (!l.on) continue;
    nearestOnTrack(l.x, l.z, there);
    const gap = wrapGap(there.along - along);
    const lat = lateralOf(l.x, l.z, there);
    if (Math.abs(lat) > PACE.sideReach) continue;
    const px = l.x + l.vx * PACE.lean;
    const pz = l.z + l.vz * PACE.lean;
    const soon = lateralOf(px, pz, nearestOnTrack(px, pz, there));
    const its = l.vx * tx + l.vz * tz;
    if (l === pace.rival) {
      rivalGap = gap;
      rivalClosing = car.speed - its;
    }
    if (gap > 0 && gap < window) {
      const mineThere = lineAt(pace, along + gap);
      const apart = Math.max(
        Math.min(lat, soon) - Math.max(mine, mineThere),
        Math.min(mine, mineThere) - Math.max(lat, soon),
      );
      const dropping = pace.role === 'back' && l === pace.rival;
      if (dropping || apart < 2 * CAR.radius + PACE.sideRoom) {
        const stalk = pace.role === 'attack' && !pace.out && l === pace.rival;
        const room = stalk
          ? gap - PACE.stalkGap
          : gap - PACE.standoff - PACE.followTime * car.speed;
        const v = room >= 0 ? its + Math.sqrt(2 * PACE.followBrake * room) : its + room;
        follow = Math.min(follow, Math.max(0, v));
      }
      if (gap < frontGap) {
        front = l;
        frontGap = gap;
        frontLat = lat;
        frontClosing = car.speed - its;
      }
    }
    if (self && l.chasing === self && gap <= PACE.clearAhead && gap > rearGap) {
      rear = l;
      rearGap = gap;
    }
  }

  // The race: free, going for a pass, defending or dropping back.
  pace.cool = Math.max(0, pace.cool - dt);
  const end = () => {
    pace.role = 'free';
    pace.rival = null;
    pace.held = 0;
    pace.cool = PACE.cool;
    pace.returning = false;
  };
  if (pace.role !== 'free' && Number.isNaN(rivalGap)) end();
  else if (pace.role === 'attack') {
    pace.attackFor += dt;
    if (!pace.out && rivalGap < PACE.pullGap) pace.out = true;
    if (pace.out) pace.outFor += dt;
    pace.besideFor = Math.abs(rivalGap) < PACE.beside ? pace.besideFor + dt : 0;
    if (rivalGap < -PACE.clearBehind || rivalGap >= window) {
      if (rivalGap < 0) pace.tries = 0;
      end();
    } else if (pace.outFor > PACE.giveUp && rivalGap > 2 * CAR.radius && rivalClosing <= 0)
      pace.role = 'back';
    else if (!pace.out && pace.attackFor > PACE.stalkMax) {
      pace.tries = pace.lastRival === pace.rival ? pace.tries + 1 : 1;
      pace.lastRival = pace.rival;
      end();
      pace.cool = Math.min(PACE.coolMax, PACE.coolAfterBack * PACE.coolGrow ** (pace.tries - 1));
    } else if (pace.besideFor > PACE.besideMax && rivalClosing <= PACE.besideGain)
      pace.role = 'back';
  } else if (pace.role === 'defend') {
    if (pace.rival!.chasing !== self) end();
  } else if (pace.role === 'back') {
    if (rivalGap >= PACE.standoff || rivalGap < 0) {
      pace.tries = pace.lastRival === pace.rival ? pace.tries + 1 : 1;
      pace.lastRival = pace.rival;
      end();
      pace.cool = Math.min(PACE.coolMax, PACE.coolAfterBack * PACE.coolGrow ** (pace.tries - 1));
    }
  }
  if (pace.role === 'free') {
    pace.held = follow < car.speed + 1 ? pace.held + dt : 0;
    if (rear) {
      pace.role = 'defend';
      pace.rival = rear;
      pace.side = -(rear.lane ?? 1);
    } else if (
      front &&
      pace.cool <= 0 &&
      follow < Infinity &&
      frontGap < PACE.standoff + PACE.followTime * car.speed + PACE.attackGap &&
      (frontClosing > PACE.attackClose || pace.held > PACE.attackAfter) &&
      toLip(along) > PACE.attackLip
    ) {
      pace.role = 'attack';
      pace.rival = front;
      pace.attackFor = 0;
      pace.out = false;
      pace.outFor = 0;
      pace.besideFor = 0;
      // The inside of the bend ahead (right is + across the road, and turning right makes the
      // heading smaller); with none, the lane with more room past it.
      const now = aim.heading;
      poseAt(along + PACE.bendAhead, aim);
      const turn = wrapAngle(aim.heading - now);
      pace.side = Math.abs(turn) > PACE.bendTurn ? (turn < 0 ? 1 : -1) : -Math.sign(frontLat) || 1;
    }
  }
  const racing = pace.role !== 'free' && (pace.role !== 'attack' || pace.out);
  // Back from a race with nothing near, it blends from its lane straight to the fast line at
  // racing speed; anything near and it is an ordinary car off the centre line again.
  if (racing || any || (pace.split === 0 && pace.offset === pace.chosen)) pace.returning = false;
  const returning = pace.returning;
  if (returning && pace.split === 0) pace.offset = pace.chosen = 0;
  if (self) {
    self.chasing = pace.role === 'attack' && pace.out ? pace.rival : null;
    self.lane = pace.side;
  }

  // Choose a line: keep the one it has while it has room; else the centre, the right, the left,
  // in that order, the first with room.
  const clearOf = (line: number) => (line === 0 ? clear0 : line > 0 ? clearR : clearL);
  let chosen = pace.chosen;
  if (!any) chosen = racing ? pace.side * PACE.offset : returning ? pace.chosen : 0;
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
  const moves = racing || returning || !outward || car.speed <= PACE.passSpeed + PACE.moveMargin;
  if (moves) {
    const move = PACE.offsetRate * dt;
    pace.offset += Math.max(-move, Math.min(move, chosen - pace.offset));
  }
  // With nothing near and back on the centre line, it blends onto the fast line; else off it.
  // The fast line itself is never rate-limited: its slope across the road reaches 0.3 m per metre.
  const split =
    any || racing || (!returning && (chosen !== 0 || Math.abs(pace.offset) > PACE.onLine)) ? 1 : 0;
  const splitRate = 1 / (racing || returning ? PACE.raceSplitTime : PACE.splitTime);
  const ease = dt * splitRate;
  pace.split += Math.max(-ease, Math.min(ease, split - pace.split));

  // Steer at the point ahead on the line it drives.
  const lead = aheadFor(car.speed);
  const aimAlong = along + lead;
  let line = lineAt(pace, aimAlong);
  const off = mine - lineAt(pace, along);
  if (pace.split === 0) {
    const keep = Math.max(0, Math.abs(off) - PACE.joinSlope * lead);
    line += Math.sign(off) * keep;
  }
  poseAt(aimAlong, aim);
  const ax = aim.x - Math.cos(aim.heading) * line;
  const az = aim.z + Math.sin(aim.heading) * line;
  out.steer = steerToward(car, ax, az);

  // Lined up on the line it drives again? Not while it blends between lines or moves across.
  if ((pace.split > 0 && pace.split < 1) || pace.offset !== chosen) pace.joined = false;
  else if (
    !pace.joined &&
    Math.abs(off) < (racing || returning ? PACE.raceJoinGap : PACE.joinGap) &&
    Math.abs(wrapAngle(car.heading - lineHeading(pace, along))) <
      (racing || returning ? PACE.raceJoinAngle : PACE.joinAngle)
  )
    pace.joined = true;

  // Speed.
  if (touching) pace.yieldLeft = PACE.yield;
  else pace.yieldLeft = Math.max(0, pace.yieldLeft - dt);
  // Off the centre line past a blocker it is always at passing speed, so it never takes a bend or
  // a ramp fast and crooked. Racing in a lane, or on its way back from one, it is not: the bends
  // of the line it will drive set its speed.
  const slow =
    (ahead && clearOf(chosen) < PACE.ample) ||
    (!racing && !returning && (Math.abs(pace.offset) > PACE.onLine || chosen !== 0));
  // The bend ahead: the turn of the line it drives over `bendSpan` metres gives its radius, and
  // the car's own turning circle (CAR.turnRadiusMin + CAR.turnRadiusPerSpeed · speed) has to fit
  // inside it. The fast line turns less than the centre line, so it corners faster there.
  // Bends further on count less by what it can shed braking before them.
  const fit = PACE.bendFit * pace.traits.corner;
  const decel = 2 * PACE.bendBrake * pace.traits.brake;
  const reach = PACE.bendReach + PACE.bendSpan;
  // The line is read as it will be when the car gets there: still moving across the road, or
  // still blending between lines, so a car swinging into a lane at a bend slows for the swing too.
  const v0 = Math.max(car.speed, PACE.bendFloor);
  for (let d = 0, i = 0; d <= reach; d += PACE.bendStep, i++) {
    const s = along + PACE.bendFrom + d;
    const t = (PACE.bendFrom + d) / v0;
    planned(pace, s - 1, t, split, splitRate, moves, off, PACE.bendFrom + d - 1, aim);
    const x0 = aim.x;
    const z0 = aim.z;
    planned(pace, s + 1, t, split, splitRate, moves, off, PACE.bendFrom + d + 1, aim);
    headings[i] = Math.atan2(aim.x - x0, aim.z - z0);
    pointsX[i] = (aim.x + x0) / 2;
    pointsZ[i] = (aim.z + z0) / 2;
  }
  const span = PACE.bendSpan / PACE.bendStep;
  let bend = Infinity;
  for (let i = 0; i * PACE.bendStep <= PACE.bendReach; i++) {
    const turn = Math.abs(wrapAngle(headings[i + span]! - headings[i]!));
    if (turn < 1e-3) continue;
    // Its length along the line it drives: longer than the centre line's outside a bend.
    let length = 0;
    for (let j = i; j < i + span; j++)
      length += Math.hypot(pointsX[j + 1]! - pointsX[j]!, pointsZ[j + 1]! - pointsZ[j]!);
    const v = Math.max(
      PACE.bendFloor,
      ((fit * PACE.bendSpan) / turn - CAR.turnRadiusMin) / CAR.turnRadiusPerSpeed,
    );
    bend = Math.min(bend, Math.sqrt(v * v + decel * i * PACE.bendStep));
  }
  // In a lane it does not jump: the car flies straight and the lane may bend under it.
  const lip =
    pace.joined && !(racing && pace.split > 0 && Math.abs(pace.offset) > PACE.onLine)
      ? Infinity
      : Math.sqrt(
          PACE.passSpeed * PACE.passSpeed + decel * Math.max(0, toLip(along) - PACE.joinBefore),
        );
  const cap = Math.min(pace.cap, bend, follow, lip, slow ? PACE.passSpeed : Infinity);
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
  if (g > 0) return g < PACE.aheadWithin ? PACE.aheadCap : Infinity;
  if (g >= -PACE.behindWithin) return PACE.behindCap;
  return Infinity;
}
