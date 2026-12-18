/**
 * The light trails behind the car: where each rear lamp has been in the last moments, kept as a
 * short list of points, newest first. Pure state and maths; `scene/CarTrails.tsx` draws a ribbon
 * through them that fades with each point's age.
 */
export const TRAIL = {
  /** Points kept for each lamp, and the metres between two of them. */
  points: 24,
  spacing: 0.3,
  /** Seconds a point of the trail stays lit. */
  life: 0.2,
  /** No trail below `from` metres a second; full brightness at `full`. */
  from: 8,
  full: 20,
  /** A move this long in one step is a jump to another place: the trail starts again. */
  jump: 5,
  /** Half the ribbon's width at the lamp, metres, driving and at a full boost; its far end is `taper` of that. */
  taper: 0.3,
  halfWidth: 0.035,
  boostHalfWidth: 0.08,
  /** The lamps in the car's frame: metres to each side, up, and behind the centre. */
  side: 0.76,
  up: 1.12,
  back: 1.67,
  /** The brightness at the lamp at full speed: under 1, so the trail is a soft wake, not a beam. */
  peak: 0.9,
} as const;

export interface Trail {
  /** `x, y, z` triples, the newest (the lamp itself) first. */
  xyz: Float32Array;
  /** The time each point was laid, seconds. */
  born: Float32Array;
  /** How many points are in use, 0 to `TRAIL.points`. */
  count: number;
}

export function createTrail(): Trail {
  return {
    xyz: new Float32Array(TRAIL.points * 3),
    born: new Float32Array(TRAIL.points),
    count: 0,
  };
}

/**
 * Moves the trail's head to the lamp's place at time `t`. Once the head is `spacing` from the
 * point behind it, that place is kept and the oldest point falls off the end.
 */
export function stepTrail(trail: Trail, x: number, y: number, z: number, t: number): void {
  const { xyz, born } = trail;
  const fromHead = Math.hypot(x - xyz[0]!, y - xyz[1]!, z - xyz[2]!);
  if (trail.count === 0 || fromHead > TRAIL.jump) {
    trail.count = 1;
  } else if (
    trail.count === 1 ||
    Math.hypot(x - xyz[3]!, y - xyz[4]!, z - xyz[5]!) >= TRAIL.spacing
  ) {
    xyz.copyWithin(3, 0, (TRAIL.points - 1) * 3);
    born.copyWithin(1, 0, TRAIL.points - 1);
    trail.count = Math.min(TRAIL.points, trail.count + 1);
  }
  xyz[0] = x;
  xyz[1] = y;
  xyz[2] = z;
  born[0] = t;
}

/** How bright the trail is at `speed` metres a second, 0 to 1: none in reverse or when slow. */
export function trailLevel(speed: number): number {
  const u = Math.min(1, Math.max(0, (speed - TRAIL.from) / (TRAIL.full - TRAIL.from)));
  return u * u * (3 - 2 * u);
}

/**
 * How much of its light a point laid `age` seconds ago still has, 1 to 0: it falls fastest at
 * first, so the trail is brightest at the lamp and thins out behind.
 */
export function trailFade(age: number): number {
  const left = Math.min(1, Math.max(0, 1 - age / TRAIL.life));
  return left * left * left;
}
