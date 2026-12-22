import { CAR } from './car.ts';
import { CHASE, createChase, stepChase } from './chase.ts';
import { projectPoint } from './project.ts';
import { poseAt, trackLength, type TrackPose } from './track.ts';

/**
 * What the chase camera sees of something beside the track during one lap driven flat out along
 * the center line. The lap is only ever seen through that camera, so where a trackside work
 * stands and how large it is are judged here, in numbers, before it is built. Pure math: the
 * camera is `stepChase` itself, lag included. Nothing hides anything: hills, buildings and other
 * works are not considered.
 */

/** A rectangle in the view: −1 to 1 across and up, as `projectPoint` gives them. */
export interface ViewRect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** A window to judge for: its shape, and the parts of it the interface covers while driving. */
export interface SightView {
  /** Width ÷ height. */
  aspect: number;
  /** The drive hint, the corner links, the mini-map with the lap time, and the dock. */
  covered: readonly ViewRect[];
}

/**
 * Measured from the interface in Drive at 1280 × 720: the drive hint, the corner links, the
 * mini-map with the lap time under it, and the dock.
 */
export const DESKTOP_VIEW: SightView = {
  aspect: 1280 / 720,
  covered: [
    { minX: -1, maxX: -0.35, minY: 0.89, maxY: 1 },
    { minX: 0.55, maxX: 1, minY: 0.86, maxY: 1 },
    { minX: 0.77, maxX: 1, minY: 0.28, maxY: 0.81 },
    { minX: -0.34, maxX: 0.34, minY: -1, maxY: -0.82 },
  ],
};

/** The same, measured at 375 × 812. */
export const PHONE_VIEW: SightView = {
  aspect: 375 / 812,
  covered: [
    { minX: -1, maxX: -0.11, minY: 0.85, maxY: 1 },
    { minX: -0.04, maxX: 1, minY: 0.87, maxY: 1 },
    { minX: 0.38, maxX: 1, minY: 0.43, maxY: 0.83 },
    { minX: -0.77, maxX: 0.77, minY: -1, maxY: -0.84 },
  ],
};

/**
 * The same, measured at 812 × 375, a phone on its side. The lap time's box under the mini-map
 * is taken to be as tall as it is on a desktop.
 */
export const LANDSCAPE_VIEW: SightView = {
  aspect: 812 / 375,
  covered: [
    { minX: -1, maxX: 0.02, minY: 0.78, maxY: 1 },
    { minX: 0.3, maxX: 1, minY: 0.72, maxY: 1 },
    { minX: 0.71, maxX: 1, minY: -0.22, maxY: 0.64 },
    { minX: -0.54, maxX: 0.54, minY: -1, maxY: -0.65 },
  ],
};

/** Something standing beside or over the track, as an upright rectangle. */
export interface Work {
  x: number;
  z: number;
  /** How far its foot is above the ground. */
  baseY: number;
  height: number;
  width: number;
  /**
   * The heading its face looks along, for something flat (a board, a wall of letters). Left out
   * for something as wide from every side, which is measured square to the camera.
   */
  facing?: number;
  /** A clear opening at its foot, centered, for something the road passes through. */
  opening?: { width: number; height: number };
}

/** What one lap shows of a work. Times are seconds at the speed driven. */
export interface Sight {
  /** How long it is in the frame and large enough to read. */
  seconds: number;
  /** The part of `seconds` during which the middle of what shows is clear of the interface. */
  clear: number;
  /** The largest share of the frame's height it fills while in the frame. */
  tall: number;
  /** The largest share of the frame's width it fills while in the frame. */
  wide: number;
  /** How long it stands in front of the road ahead of the car. */
  road: number;
  /** Distance along the lap at which it is tallest in the frame. */
  bestAt: number;
}

/** What a lap must show of a work for it to earn its place. */
export interface SightMinimum {
  seconds: number;
  tall: number;
}

/**
 * The least a new work may show. The name sign, the standard, shows for 6.4 s at up to 23% of
 * the frame's height on a desktop and for 4.3 s on a phone; a lap board shows for under 2 s and
 * a skill board for half a second, and on a phone not at all.
 */
export const SIGHT_MINIMUM = {
  desktop: { seconds: 2.5, tall: 0.2 },
  phone: { seconds: 1.5, tall: 0.2 },
  landscape: { seconds: 2.5, tall: 0.2 },
} as const satisfies Record<string, SightMinimum>;

/** Whether a lap shows enough of a work, clear of the interface, and leaves the road in view. */
export function earnsItsPlace(sight: Readonly<Sight>, minimum: Readonly<SightMinimum>): boolean {
  return sight.clear >= minimum.seconds && sight.tall >= minimum.tall && sight.road === 0;
}

export const SIGHT = {
  /** Meters between the points of the lap at which the view is taken. */
  step: 0.5,
  /** Driven before the start line first, so the camera's lag has settled. */
  runIn: 60,
  /** In the frame means at least this share of its rectangle is inside the window… */
  inside: 0.5,
  /** …and what shows is at least this share of the frame's height (36 px of 720). */
  legible: 0.05,
  /** The road ahead of the car, as meters along the center line, and the height looked at. */
  roadAhead: [8, 16, 24, 32, 48],
  roadY: 0.5,
} as const;

/** Scratch points, reused: a corner being projected, the camera and what it looks at. */
type Point = [x: number, y: number, z: number];
const corner: Point = [0, 0, 0];
const camera: Point = [0, 0, 0];
const target: Point = [0, 0, 0];

/**
 * Projects an upright rectangle `width` across, from `y0` to `y1`, centered on the work, into
 * `out`. Returns false when any corner is behind the camera.
 */
function projectRect(
  work: Readonly<Work>,
  width: number,
  y0: number,
  y1: number,
  aspect: number,
  out: ViewRect,
): boolean {
  // Across the face: square to its facing, or square to the line from the camera.
  let ax: number;
  let az: number;
  if (work.facing === undefined) {
    const dx = work.x - camera[0];
    const dz = work.z - camera[2];
    const d = Math.hypot(dx, dz) || 1;
    ax = dz / d;
    az = -dx / d;
  } else {
    ax = Math.cos(work.facing);
    az = -Math.sin(work.facing);
  }
  out.minX = Infinity;
  out.minY = Infinity;
  out.maxX = -Infinity;
  out.maxY = -Infinity;
  for (let i = 0; i < 4; i++) {
    const side = i < 2 ? -0.5 : 0.5;
    corner[0] = work.x + ax * width * side;
    corner[1] = i % 2 === 0 ? y0 : y1;
    corner[2] = work.z + az * width * side;
    const p = projectPoint(camera, target, CHASE.fovDeg, aspect, corner);
    if (!p.ahead) return false;
    out.minX = Math.min(out.minX, p.x);
    out.maxX = Math.max(out.maxX, p.x);
    out.minY = Math.min(out.minY, p.y);
    out.maxY = Math.max(out.maxY, p.y);
  }
  return true;
}

function within(r: Readonly<ViewRect>, x: number, y: number): boolean {
  return x >= r.minX && x <= r.maxX && y >= r.minY && y <= r.maxY;
}

const clamp1 = (v: number): number => Math.max(-1, Math.min(1, v));

/** Where the chase camera stands and what it looks at, as two points. */
export interface ChaseView {
  position: [x: number, y: number, z: number];
  target: [x: number, y: number, z: number];
}

/**
 * The chase camera `along` meters round the lap, on a window of `aspect`, with the car driven
 * along the center line at `speed`: the same camera `sightline` looks through, its lag settled
 * over the same run-in. A work that is read from one point takes its eye from here.
 */
export function chaseCameraAt(
  along: number,
  aspect: number,
  speed: number = CAR.maxSpeed,
): ChaseView {
  const chase = createChase();
  const pose: TrackPose = { x: 0, z: 0, heading: 0 };
  const subject = { x: 0, z: 0, heading: 0, speed };
  const dt = SIGHT.step / speed;
  const steps = Math.round(SIGHT.runIn / SIGHT.step);
  for (let i = -steps; i <= 0; i++) {
    poseAt((((along + i * SIGHT.step) % trackLength) + trackLength) % trackLength, pose);
    subject.x = pose.x;
    subject.z = pose.z;
    subject.heading = pose.heading;
    stepChase(chase, subject, aspect, dt, false, CAR.maxSpeed);
  }
  return {
    position: [chase.x, chase.y, chase.z],
    target: [chase.targetX, chase.targetY, chase.targetZ],
  };
}

/**
 * Drives one lap along the center line at `speed` with the chase camera following, and reports
 * what `view` shows of `work`.
 */
export function sightline(
  work: Readonly<Work>,
  view: Readonly<SightView>,
  speed: number = CAR.maxSpeed,
): Sight {
  const chase = createChase();
  const pose: TrackPose = { x: 0, z: 0, heading: 0 };
  const ahead: TrackPose = { x: 0, z: 0, heading: 0 };
  const subject = { x: 0, z: 0, heading: 0, speed };
  const rect: ViewRect = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  const gap: ViewRect = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  const dt = SIGHT.step / speed;
  const sight: Sight = { seconds: 0, clear: 0, tall: 0, wide: 0, road: 0, bestAt: 0 };
  const top = work.baseY + work.height;

  for (let s = -SIGHT.runIn; s < trackLength; s += SIGHT.step) {
    poseAt((s + trackLength) % trackLength, pose);
    subject.x = pose.x;
    subject.z = pose.z;
    subject.heading = pose.heading;
    stepChase(chase, subject, view.aspect, dt, false, CAR.maxSpeed);
    if (s < 0) continue;
    camera[0] = chase.x;
    camera[1] = chase.y;
    camera[2] = chase.z;
    target[0] = chase.targetX;
    target[1] = chase.targetY;
    target[2] = chase.targetZ;
    if (!projectRect(work, work.width, work.baseY, top, view.aspect, rect)) continue;

    // Standing in front of the road: a point of the road ahead lies behind the work's rectangle
    // and not in its opening.
    const reach = Math.hypot(work.x - camera[0], work.z - camera[2]);
    const open =
      work.opening !== undefined &&
      projectRect(
        work,
        work.opening.width,
        work.baseY,
        work.baseY + work.opening.height,
        view.aspect,
        gap,
      );
    for (const d of SIGHT.roadAhead) {
      poseAt((s + d) % trackLength, ahead);
      if (Math.hypot(ahead.x - camera[0], ahead.z - camera[2]) <= reach) continue;
      corner[0] = ahead.x;
      corner[1] = SIGHT.roadY;
      corner[2] = ahead.z;
      const p = projectPoint(camera, target, CHASE.fovDeg, view.aspect, corner);
      if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || !within(rect, p.x, p.y)) continue;
      if (open && within(gap, p.x, p.y)) continue;
      sight.road += dt;
      break;
    }

    const area = (rect.maxX - rect.minX) * (rect.maxY - rect.minY);
    const minX = clamp1(rect.minX);
    const maxX = clamp1(rect.maxX);
    const minY = clamp1(rect.minY);
    const maxY = clamp1(rect.maxY);
    const shown = (maxX - minX) * (maxY - minY);
    const tall = (maxY - minY) / 2;
    if (area <= 0 || shown / area < SIGHT.inside || tall < SIGHT.legible) continue;
    sight.seconds += dt;
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    if (!view.covered.some((c) => within(c, midX, midY))) sight.clear += dt;
    if (tall > sight.tall) {
      sight.tall = tall;
      sight.bestAt = s;
    }
    sight.wide = Math.max(sight.wide, (maxX - minX) / 2);
  }
  return sight;
}
