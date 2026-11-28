import { stepSpring, type Spring } from './damp.ts';
import type { Station } from './layout.ts';

/**
 * The camera rig's motion: six critically damped springs, three for where the camera is and
 * three for what it looks at, each following the current station (ADR 4). Springs, not timed
 * tweens, so a new destination mid-move bends the path smoothly. Pure state; the scene copies
 * the values onto the camera each frame.
 */
export interface Rig {
  position: [Spring, Spring, Spring];
  target: [Spring, Spring, Spring];
  /** False until the first station is applied: the first frame cuts, it does not travel. */
  placed: boolean;
  /**
   * Extra height to add to the camera this frame. A long move arcs upward in the middle, like
   * a crane shot, which also carries the camera over what stands between two places instead of through it.
   */
  lift: number;
  /** The station being travelled to, and how far away it was when the move began. */
  goal: Station | null;
  span: number;
}

/** Natural frequency of the springs, in 1/seconds. A move settles in a little over a second. */
export const RIG_OMEGA = 3.5;
/** Longest step fed to the springs, so a stalled frame does not fling the camera. */
export const RIG_MAX_DT = 0.1;
/** The arc's peak height is this share of the move's length, up to `RIG_MAX_LIFT` metres. */
export const RIG_LIFT_PER_METRE = 0.12;
export const RIG_MAX_LIFT = 3.5;

const spring = (): Spring => ({ value: 0, velocity: 0 });

export function createRig(): Rig {
  return {
    position: [spring(), spring(), spring()],
    target: [spring(), spring(), spring()],
    placed: false,
    lift: 0,
    goal: null,
    span: 0,
  };
}

/** Puts the camera at the station at once, at rest. */
export function snapRig(rig: Rig, station: Station): void {
  for (let i = 0; i < 3; i++) {
    const p = rig.position[i as 0 | 1 | 2];
    const t = rig.target[i as 0 | 1 | 2];
    p.value = station.position[i as 0 | 1 | 2];
    p.velocity = 0;
    t.value = station.target[i as 0 | 1 | 2];
    t.velocity = 0;
  }
  rig.placed = true;
  rig.lift = 0;
  rig.goal = station;
  rig.span = 0;
}

/** Distance over the ground from the camera to the station. */
function groundDistance(rig: Rig, station: Station): number {
  return Math.hypot(
    rig.position[0].value - station.position[0],
    rig.position[2].value - station.position[2],
  );
}

/**
 * Advances the rig toward the station by `dt` seconds. The first call, and every call with
 * `cut` set (reduced motion), goes straight there. Allocation-free.
 */
export function stepRig(rig: Rig, station: Station, dt: number, cut = false): void {
  if (!rig.placed || cut) {
    snapRig(rig, station);
    return;
  }
  if (station !== rig.goal) {
    rig.goal = station;
    rig.span = groundDistance(rig, station);
  }
  const step = Math.min(Math.max(dt, 0), RIG_MAX_DT);
  for (let i = 0; i < 3; i++) {
    const axis = i as 0 | 1 | 2;
    stepSpring(rig.position[axis], station.position[axis], RIG_OMEGA, step);
    stepSpring(rig.target[axis], station.target[axis], RIG_OMEGA, step);
  }
  // A parabola over the move: zero at both ends, highest halfway.
  const done =
    rig.span > 0.5 ? Math.min(1, Math.max(0, 1 - groundDistance(rig, station) / rig.span)) : 1;
  rig.lift = Math.min(rig.span * RIG_LIFT_PER_METRE, RIG_MAX_LIFT) * 4 * done * (1 - done);
}

/** True once the camera is within `epsilon` metres of the station and nearly still. */
export function rigSettled(rig: Rig, station: Station, epsilon = 0.01): boolean {
  for (let i = 0; i < 3; i++) {
    const axis = i as 0 | 1 | 2;
    const p = rig.position[axis];
    const t = rig.target[axis];
    if (Math.abs(p.value - station.position[axis]) > epsilon) return false;
    if (Math.abs(t.value - station.target[axis]) > epsilon) return false;
    if (Math.abs(p.velocity) > epsilon || Math.abs(t.velocity) > epsilon) return false;
  }
  return true;
}
