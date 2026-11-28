import { BAY_COUNT, PADDOCK, PAVED, bayAngle } from './layout.ts';

/**
 * The project area as pie slices (docs/world.md, "Moving"): while the car is on the paddock pad,
 * the bay whose slice it is in is the focused project. Pure geometry with hysteresis, so the
 * focus does not flicker at a slice's edge, at the middle of the pad or at its rim.
 */
export const SECTORS = {
  /** Focus starts within this of the pad's centre: the pad's own radius. */
  enter: PAVED.pad.r,
  /** Focus ends this far out: a little beyond the rim. */
  leave: PAVED.pad.r + 2,
  /** Nearer the centre than this, direction means little: the focus stays as it is. */
  hub: 3,
  /** Focus moves to a neighbour only once the car is this far (radians) past the boundary. */
  edge: (4 * Math.PI) / 180,
} as const;

/** The angle between two directions, 0 to π. */
function apart(a: number, b: number): number {
  const d = Math.abs(a - b) % (2 * Math.PI);
  return d > Math.PI ? 2 * Math.PI - d : d;
}

/** How far a direction from the centre is from bay `i`'s own direction, radians. */
function fromBay(i: number, direction: number): number {
  return apart(direction, bayAngle(i));
}

/**
 * The bay whose slice a point is in, whatever its distance from the centre: the one whose
 * direction is nearest. Allocates nothing.
 */
export function sectorAt(x: number, z: number): number {
  const direction = Math.atan2(z - PADDOCK.z, x - PADDOCK.x);
  let best = 0;
  let least = Infinity;
  for (let i = 0; i < BAY_COUNT; i++) {
    const d = fromBay(i, direction);
    if (d < least) {
      least = d;
      best = i;
    }
  }
  return best;
}

/**
 * The focused bay for a car at (x, z), given the bay focused before (`current`, −1 for none).
 * Returns 0 to 5 on the pad and −1 off it. The focus is sticky: it starts at the rim and ends
 * 2 m beyond it, holds through the middle of the pad, and moves to a neighbour only once the
 * car is clearly past the boundary.
 */
export function stepSector(current: number, x: number, z: number): number {
  const r = Math.hypot(x - PADDOCK.x, z - PADDOCK.z);
  if (current < 0) return r <= SECTORS.enter ? sectorAt(x, z) : -1;
  if (r > SECTORS.leave) return -1;
  if (r < SECTORS.hub) return current;
  const next = sectorAt(x, z);
  if (next === current) return current;
  const direction = Math.atan2(z - PADDOCK.z, x - PADDOCK.x);
  // Past the boundary by `edge`: the boundary is where the two bays are equally far.
  const past = (fromBay(current, direction) - fromBay(next, direction)) / 2;
  return past > SECTORS.edge ? next : current;
}
