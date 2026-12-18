import { SIGN } from './layout.ts';
import { PALETTE } from './palette.ts';

/**
 * The volley that ends the opening show (`dev/show-proposal.md`): five shells go up from behind
 * the hill as the lamps go out and burst over the name, in the car's colours, then fall away.
 * Pure: where a spark is at any moment is a function of the show's time (the seconds since the
 * show began; `OVERTURE.volley` says when it runs), so the shader and the tests use the same
 * formulas, and the schedule is seeded, so it is the same on every machine.
 *
 * A shell's sparks are points. Each spark has a short trail of points behind it, the same path
 * a little earlier and a little dimmer. Before it bursts a shell is one spark, the first, rising
 * with its own trail; the others wait, dark.
 */
export const FIREWORKS = {
  /** Seeds the shells' places and the sparks' speeds. */
  seed: 1218,
  shells: 5,
  /**
   * When each shell bursts, seconds: three a quarter of a second apart as the lamps go out, a
   * pause, then two. Never more than three in any second, so nothing flashes.
   */
  bursts: [6.2, 6.45, 6.7, 7.2, 7.45],
  /** How long a shell takes to climb, from `launch` up, before it bursts. */
  rise: 0.4,
  /** The height a shell is fired from, metres: behind the hill, which hides its first climb. */
  launch: 2,
  /**
   * Where each shell bursts: metres across from the name's middle, metres up, with up to `jitter`
   * either way (seeded), behind the name's plane by `behind`. All above the name, and whole in
   * the resting view on a phone as well as a wide window.
   */
  across: [-14, 14, 0, -7, 20],
  up: [52, 57, 54, 58, 51],
  jitter: 2,
  behind: 12,
  /** The shells' colours, in order: the car's livery, its accent, the helmet and the kerbs. */
  colours: [
    PALETTE.livery,
    PALETTE.liveryAccent,
    PALETTE.helmet,
    PALETTE.kerbWhite,
    PALETTE.livery,
  ],
  /**
   * A burst: its sparks leave at up to `speed` metres a second (the slowest at `slow` of it) and
   * slow down as `1 / e` of their speed per `1 / drag` seconds, so they reach at most
   * `speed / drag` metres; `gravity` pulls them down; they last `life` seconds and come up to
   * full over `attack`.
   */
  burst: { speed: 36, slow: 0.55, drag: 2.4, gravity: 5, life: 1.35, attack: 0.08 },
  /** Each spark's trail: points behind it, `gap` seconds apart, each `weight` as bright and `scale` as big. */
  trail: {
    points: 5,
    gap: 0.04,
    weight: [1, 0.6, 0.38, 0.22, 0.1],
    scale: [1, 0.85, 0.7, 0.55, 0.4],
  },
  /** How bright a rising shell is, against a spark's 1. */
  rocket: 0.9,
  /** How each point is drawn: its size in metres, the most pixels it may cover, and its glow. */
  look: { size: 1.7, maxPixels: 14, strength: 1.8 },
} as const;

/** When the last point of the last spark has faded, seconds. At most `OVERTURE.volley.to`. */
export const VOLLEY_END =
  FIREWORKS.bursts[FIREWORKS.shells - 1]! +
  FIREWORKS.burst.life +
  (FIREWORKS.trail.points - 1) * FIREWORKS.trail.gap;

/** The volley for a number of sparks to a shell. Spark `j` of shell `s` is index `s * sparks + j`. */
export interface Volley {
  sparks: number;
  /** Points in all: shells × sparks × trail points. */
  points: number;
  /** Where each shell bursts, `x, y, z`. */
  centre: Float32Array;
  /** Each spark's velocity at the burst, `x, y, z`, metres a second. */
  velocity: Float32Array;
}

/** A small seeded generator (mulberry32): 0 up to 1. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How many sparks each shell gets for `points` points in all (`QUALITY_OF.sparks`). */
export function sparksFor(points: number): number {
  return Math.max(1, Math.floor(points / (FIREWORKS.shells * FIREWORKS.trail.points)));
}

/** Builds the volley for `sparks` sparks to a shell. The same seed always gives the same one. */
export function buildVolley(sparks: number, seed: number = FIREWORKS.seed): Volley {
  const random = seeded(seed);
  const { shells, burst, trail } = FIREWORKS;
  const centre = new Float32Array(shells * 3);
  const velocity = new Float32Array(shells * sparks * 3);
  for (let s = 0; s < shells; s++) {
    const jitter = () => (random() * 2 - 1) * FIREWORKS.jitter;
    centre.set(
      [
        SIGN.x + FIREWORKS.across[s]! + jitter(),
        FIREWORKS.up[s]! + jitter(),
        SIGN.z - FIREWORKS.behind,
      ],
      s * 3,
    );
    for (let j = 0; j < sparks; j++) {
      // Evenly over the sphere (a Fibonacci spiral), each at its own seeded share of the speed.
      const y = 1 - (2 * (j + 0.5)) / sparks;
      const ring = Math.sqrt(1 - y * y);
      const turn = j * Math.PI * (3 - Math.sqrt(5));
      const speed = burst.speed * (burst.slow + (1 - burst.slow) * Math.sqrt(random()));
      velocity.set(
        [Math.cos(turn) * ring * speed, y * speed, Math.sin(turn) * ring * speed],
        (s * sparks + j) * 3,
      );
    }
  }
  return { sparks, points: shells * sparks * trail.points, centre, velocity };
}

/**
 * Where trail point `trail` of spark `spark` of shell `shell` is at `time` (seconds from the
 * start of the show), `x, y, z` into `out`, and how bright it is, 0 (not there) to 1. A shell
 * climbs as its first spark, then bursts; a spark is full `attack` after the burst and fades to
 * nothing over `life`. Allocates nothing.
 */
export function sparkAt(
  v: Volley,
  shell: number,
  spark: number,
  trail: number,
  time: number,
  out: [number, number, number],
): number {
  const { burst, rise, launch, rocket } = FIREWORKS;
  const age = time - trail * FIREWORKS.trail.gap;
  const tau = age - FIREWORKS.bursts[shell]!;
  const cx = v.centre[shell * 3]!;
  const cy = v.centre[shell * 3 + 1]!;
  const cz = v.centre[shell * 3 + 2]!;
  const weight = FIREWORKS.trail.weight[trail]!;
  if (tau < 0) {
    // Climbing: only the first spark, slowing as it goes.
    const rho = (age - (FIREWORKS.bursts[shell]! - rise)) / rise;
    if (spark !== 0 || rho < 0) return 0;
    out[0] = cx;
    out[1] = launch + (cy - launch) * (1 - (1 - rho) * (1 - rho));
    out[2] = cz;
    return rocket * weight;
  }
  if (tau > burst.life) return 0;
  const i = (shell * v.sparks + spark) * 3;
  const reach = (1 - Math.exp(-burst.drag * tau)) / burst.drag;
  out[0] = cx + v.velocity[i]! * reach;
  out[1] = cy + v.velocity[i + 1]! * reach - 0.5 * burst.gravity * tau * tau;
  out[2] = cz + v.velocity[i + 2]! * reach;
  const left = 1 - tau / burst.life;
  return Math.min(1, tau / burst.attack) * left * left * weight;
}
