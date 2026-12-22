import { wrapAngle } from './car.ts';
import { createChase, stepChase, type Chase, type ChaseSubject } from './chase.ts';
import { damp } from './damp.ts';
import { GARAGE, type Move, type Station } from './layout.ts';
import { createRig, snapRig, stepRig, type Rig } from './rig.ts';

/**
 * The camera director (docs/world.md, "Camera"): one camera for both modes. While driving it is
 * the chase camera; at a place, and for the first view, it rests at a station; between the two
 * it swings round the car. Pure state; the scene copies `position` and `target` onto the camera
 * each frame.
 */
export const DIRECTOR = {
  /** How fast the blend between chase and station moves, 1/s. About a second and a half end to end. */
  blendLambda: 2.7,
  /** A swing half way round the car takes this many times longer again than no swing. */
  slowForTurn: 1.5,
  /** Stations further from the car than this (meters) slow the swing more, up to the factor. */
  nearReach: 8,
  maxReachFactor: 1.6,
  /** Below this blend the camera counts as driving: a new visit snaps the station rig first. */
  drivingBelow: 0.05,
  /** The chase camera keeps this far inside the garage's walls and under its roof, meters. */
  indoorMargin: 0.6,
  /** The indoor limits fade in over this depth past the opening, meters, so nothing jumps. */
  indoorFade: 2,
} as const;

type Triple = [number, number, number];

export interface Director {
  chase: Chase;
  rig: Rig;
  /** 0 on the chase camera, 1 at a station. */
  blend: number;
  /** False until the first step, which cuts to where the camera belongs. */
  started: boolean;
  /**
   * The angle the camera swings through round the car between the chase pose and the station,
   * kept continuous from frame to frame so the swing never changes side halfway.
   */
  sweep: number;
  /** A timed move in progress (`startMove`): leaving the landing, or coming back to it. */
  move: TimedMove;
  /** Where the camera is and what it looks at this frame. The same arrays every frame. */
  position: Triple;
  target: Triple;
}

/** A timed move of the camera: where it began, how long it takes, and how far along it is. */
export interface TimedMove {
  active: boolean;
  seconds: number;
  arc: number;
  /** How far the middle of the path bends to the left of its way, meters. */
  side: number;
  elapsed: number;
  position: Triple;
  target: Triple;
}

export function createDirector(): Director {
  return {
    chase: createChase(),
    rig: createRig(),
    blend: 0,
    started: false,
    sweep: 0,
    move: {
      active: false,
      seconds: 0,
      arc: 0,
      side: 0,
      elapsed: 0,
      position: [0, 0, 0],
      target: [0, 0, 0],
    },
    position: [0, 0, 0],
    target: [0, 0, 0],
  };
}

/**
 * Starts a timed move from where the camera is now (leaving the landing, or coming back). While
 * it runs, the director underneath goes straight to its goal (the station at rest, or the chase
 * pose as it moves) and the camera travels from its start to that goal in `move.seconds`, its
 * middle `move.arc` meters above the straight line. A new move, or a new station, mid-way bends
 * the path from where the camera is: nothing jumps. Does nothing before the first step.
 */
export function startMove(d: Director, move: Readonly<Move>): void {
  if (!d.started || move.seconds <= 0) return;
  const m = d.move;
  m.active = true;
  m.seconds = move.seconds;
  m.arc = move.arc;
  m.side = move.side ?? 0;
  m.elapsed = 0;
  for (let i = 0; i < 3; i++) {
    m.position[i] = d.position[i]!;
    m.target[i] = d.target[i]!;
  }
}

/**
 * The pose `t` (0 to 1) of the way along a move from `from` to `to`. The eye moves over the
 * ground eased in and out (smoothstep); in height, the same plus `arc` × 16t²(1 − t)², which is
 * `arc` at the middle and leaves and lands level; and it bends `side` × 4e(1 − e) meters to the
 * left of its way (e the eased fraction), to pass beside something rather than over it. The view
 * turns at an even rate: its bearing (the short way round), its pitch and its distance to the
 * target are eased the same way, not the target point, which would swing the view fastest where
 * the target passes close by. Writes `out`.
 */
export function movePose(
  fromPosition: Readonly<Triple>,
  fromTarget: Readonly<Triple>,
  toPosition: Readonly<Triple>,
  toTarget: Readonly<Triple>,
  arc: number,
  t: number,
  out: { position: Triple; target: Triple },
  side = 0,
): void {
  const u = clamp(t, 0, 1);
  const e = smoothstep(u);
  const rise = arc * 16 * u * u * (1 - u) * (1 - u);
  const gx = toPosition[0] - fromPosition[0];
  const gz = toPosition[2] - fromPosition[2];
  const ground = Math.hypot(gx, gz);
  // Left of the way, looking along it: (dz, −dx) normalized (heading 0 faces +Z, its left +X).
  const bend = ground > 1e-6 ? (side * 4 * e * (1 - e)) / ground : 0;
  out.position[0] = lerp(fromPosition[0], toPosition[0], e) + gz * bend;
  out.position[1] = lerp(fromPosition[1], toPosition[1], e) + rise;
  out.position[2] = lerp(fromPosition[2], toPosition[2], e) - gx * bend;
  look(fromPosition, fromTarget, lookFrom);
  look(toPosition, toTarget, lookTo);
  const yaw = lookFrom[0] + wrapAngle(lookTo[0] - lookFrom[0]) * e;
  const pitch = lerp(lookFrom[1], lookTo[1], e);
  const reach = lerp(lookFrom[2], lookTo[2], e);
  const flat = Math.cos(pitch) * reach;
  out.target[0] = out.position[0] + Math.sin(yaw) * flat;
  out.target[1] = out.position[1] + Math.sin(pitch) * reach;
  out.target[2] = out.position[2] + Math.cos(yaw) * flat;
}

const lookFrom: Triple = [0, 0, 0];
const lookTo: Triple = [0, 0, 0];

/** The view from `position` to `target` as a bearing, a pitch and a distance. Writes `out`. */
function look(position: Readonly<Triple>, target: Readonly<Triple>, out: Triple): void {
  const dx = target[0] - position[0];
  const dy = target[1] - position[1];
  const dz = target[2] - position[2];
  const flat = Math.hypot(dx, dz);
  out[0] = Math.atan2(dx, dz);
  out[1] = Math.atan2(dy, flat);
  out[2] = Math.hypot(flat, dy);
}

/**
 * Puts the camera on a timed path for this frame, after `stepDirector` has run: the director's
 * own pose is replaced by the path's. The director keeps stepping underneath, so when the path
 * ends at the station it was given, the camera is already at rest there and nothing jumps.
 */
export function followPath(
  d: Director,
  position: Readonly<Triple>,
  target: Readonly<Triple>,
): void {
  for (let i = 0; i < 3; i++) {
    d.position[i] = position[i]!;
    d.target[i] = target[i]!;
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (t: number) => t * t * (3 - 2 * t);

const OPENING_X = GARAGE.x - GARAGE.deep / 2;

/** How far the car is inside the garage: 0 outside, 1 once `indoorFade` past the opening. */
export function indoors(x: number, z: number): number {
  if (Math.abs(z - GARAGE.z) > GARAGE.wide / 2 || x > GARAGE.x + GARAGE.deep / 2) return 0;
  return clamp((x - OPENING_X) / DIRECTOR.indoorFade, 0, 1);
}

/** Whether a station looks at something inside the garage. */
function ofGarage(station: Station | null): boolean {
  return station !== null && indoors(station.focus[0], station.focus[2]) > 0;
}

const chasePosition: Triple = [0, 0, 0];

/**
 * The chase camera's position, kept inside the garage while the car is in it: within the side
 * and back walls less the margin, and under the roof. The opening side is left free. Without
 * this a car that turns round indoors has the camera standing outside a wall, which hides it.
 */
function chaseIndoors(chase: Readonly<Chase>, car: Readonly<ChaseSubject>, out: Triple): void {
  const w = indoors(car.x, car.z);
  const m = DIRECTOR.indoorMargin + GARAGE.wall;
  const maxX = GARAGE.x + GARAGE.deep / 2 - m;
  const halfZ = GARAGE.wide / 2 - m;
  out[0] = lerp(chase.x, Math.min(chase.x, maxX), w);
  out[1] = lerp(chase.y, Math.min(chase.y, GARAGE.high - DIRECTOR.indoorMargin), w);
  out[2] = lerp(chase.z, clamp(chase.z, GARAGE.z - halfZ, GARAGE.z + halfZ), w);
}

/**
 * Moves the camera one frame of `dt` seconds. `station` is where the camera should rest (a
 * place's station, or the first view), or `null` while driving; pass the same object until the
 * station changes. The chase pose is worked out every frame, so it is ready the moment the
 * visitor drives off. Between chase and station the camera swings round the car: its bearing,
 * distance and height from the car are blended, not its position, so it never passes through
 * the car when the two views stand on opposite sides of it. The first step and reduced motion
 * cut, unless the first step is given `from`: then the camera starts there and travels to the
 * station (the arrival). Writes `d.position` and `d.target`; allocates nothing.
 */
export function stepDirector(
  d: Director,
  car: Readonly<ChaseSubject>,
  station: Station | null,
  aspect: number,
  dt: number,
  reduced: boolean,
  maxSpeed: number,
  from: Station | null = null,
): void {
  // The arrival: on the very first step the camera may start from another pose (`from`) and
  // travel to its station on the rig's springs. Reduced motion starts at the station.
  const arriving = !d.started && !reduced && station !== null && from !== null;
  if (arriving) snapRig(d.rig, from);
  // Under a timed move the director goes straight to its goal; the move carries the camera there.
  if (reduced) d.move.active = false;
  const cut = reduced || !d.started || d.move.active;
  stepChase(d.chase, car, aspect, dt, reduced, maxSpeed);
  chaseIndoors(d.chase, car, chasePosition);

  if (station) {
    // A visit that begins from driving starts at its station: the springs must not fly in from
    // the last place visited. Between stations they glide.
    if (!arriving && d.blend < DIRECTOR.drivingBelow && station !== d.rig.goal) {
      snapRig(d.rig, station);
    } else stepRig(d.rig, station, dt, cut && !arriving);
  }
  // Both poses as a bearing and a distance from the car, and a height.
  const rp = d.rig.position;
  const sx = rp[0].value;
  const sy = rp[1].value + d.rig.lift;
  const sz = rp[2].value;
  const a0 = Math.atan2(chasePosition[0] - car.x, chasePosition[2] - car.z);
  const r0 = Math.hypot(chasePosition[0] - car.x, chasePosition[2] - car.z);
  const a1 = Math.atan2(sx - car.x, sz - car.z);
  const r1 = Math.hypot(sx - car.x, sz - car.z);

  const goal = station ? 1 : 0;
  // The further round the car the camera has to swing, the longer it takes: about a second for
  // a view from the same side, about two and a half from the opposite one.
  const turn = d.rig.placed ? Math.abs(wrapAngle(a1 - a0)) / Math.PI : 0;
  // A wider swing (a station far from the car) takes a little longer still.
  const reach = clamp(Math.max(r0, r1) / DIRECTOR.nearReach, 1, DIRECTOR.maxReachFactor);
  const lambda = DIRECTOR.blendLambda / (1 + DIRECTOR.slowForTurn * turn * reach);
  d.blend = cut ? goal : damp(d.blend, goal, lambda, dt);
  if (Math.abs(d.blend - goal) < 0.01) d.blend = goal;
  d.started = true;

  poseDirector(d, car, sx, sy, sz);
  if (!d.move.active) return;
  const m = d.move;
  m.elapsed += dt;
  if (m.elapsed >= m.seconds) {
    m.active = false;
    return;
  }
  movePose(m.position, m.target, d.position, d.target, m.arc, m.elapsed / m.seconds, d, m.side);
}

/** Writes the director's own pose: the chase camera, the station, or the swing between them. */
function poseDirector(
  d: Director,
  car: Readonly<ChaseSubject>,
  sx: number,
  sy: number,
  sz: number,
): void {
  const rt = d.rig.target;
  const a0 = Math.atan2(chasePosition[0] - car.x, chasePosition[2] - car.z);
  const r0 = Math.hypot(chasePosition[0] - car.x, chasePosition[2] - car.z);
  const a1 = Math.atan2(sx - car.x, sz - car.z);
  const r1 = Math.hypot(sx - car.x, sz - car.z);
  const s = smoothstep(d.blend);
  const { position, target } = d;
  if (s === 0) {
    position[0] = chasePosition[0];
    position[1] = chasePosition[1];
    position[2] = chasePosition[2];
    target[0] = d.chase.targetX;
    target[1] = d.chase.targetY;
    target[2] = d.chase.targetZ;
    d.sweep = 0;
    return;
  }
  if (s === 1) {
    position[0] = sx;
    position[1] = sy;
    position[2] = sz;
    target[0] = rt[0].value;
    target[1] = rt[1].value;
    target[2] = rt[2].value;
    d.sweep = 0;
    return;
  }
  d.sweep += wrapAngle(a1 - a0 - d.sweep);
  const a = a0 + d.sweep * s;
  // The distance closes early, so a far station's swing is no wider than it need be.
  const r = lerp(r0, r1, s * s * s);
  const x = car.x + Math.sin(a) * r;
  const z = car.z + Math.cos(a) * r;
  position[0] = x;
  position[1] = lerp(chasePosition[1], sy, s);
  // Swinging to or from a view of the garage, the camera keeps between the side walls while it
  // is as deep as the garage: a view from far out on the apron would otherwise swing round
  // through a wall, or stand outside one once the car has driven out.
  const halfZ = GARAGE.wide / 2 - DIRECTOR.indoorMargin - GARAGE.wall;
  const deep = ofGarage(d.rig.goal) ? clamp((x - OPENING_X) / DIRECTOR.indoorFade, 0, 1) : 0;
  position[2] = lerp(z, clamp(z, GARAGE.z - halfZ, GARAGE.z + halfZ), deep);
  target[0] = lerp(d.chase.targetX, rt[0].value, s);
  target[1] = lerp(d.chase.targetY, rt[1].value, s);
  target[2] = lerp(d.chase.targetZ, rt[2].value, s);
}
