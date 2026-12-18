import type { Vec3 } from './layout.ts';
import type { PaletteKey } from './palette.ts';

/**
 * The blue-hour sky as data: the gradient from the teal horizon up to deep blue, the glow low in
 * the sky behind the name sign, a seeded field of stars, and the haze that sets the far side of
 * the circuit back. The sky is drawn on a sphere that moves with the camera, so it shows no
 * parallax; the scene reads everything about it from here.
 */

/** Radius of the sky sphere, metres: beyond the furthest scenery, inside the camera's far plane. */
export const SKY_RADIUS = 300;

/** The haze, in the low-sky colour: none nearer than `near` metres, full at `far`. */
export const FOG = { colour: 'skyLow', near: 120, far: 420 } as const satisfies Record<
  string,
  number | PaletteKey
>;

export interface SkyStop {
  /** Height of the view direction: 0 at the horizon, 1 straight up (the sine of the elevation). */
  h: number;
  colour: PaletteKey;
}

/**
 * The gradient, from the horizon up. Below the first stop and above the last the colour holds;
 * between two stops it eases from one to the next.
 */
export const SKY_STOPS: readonly SkyStop[] = [
  { h: 0, colour: 'skyHorizon' },
  { h: 0.07, colour: 'skyLow' },
  { h: 0.25, colour: 'skyMid' },
  { h: 0.55, colour: 'skyHigh' },
];

/**
 * The glow low in the sky toward −Z, behind the name sign at the end of the main straight: the
 * last light of the day, half as strong as a sunset's.
 */
export const GLOW = {
  colour: 'skyGlow',
  /** Degrees above the horizon of its centre; negative, because the sun is well down. */
  elevationDeg: -1,
  /** Angle across the glow, in degrees, to where it has all but faded. */
  widthDeg: 25,
  /** How far the glow spreads sideways for each degree it rises: it lies along the horizon. */
  spread: 2.4,
  /** Share of the glow's colour at its centre, 0 to 1. */
  strength: 0.425,
} as const satisfies Record<string, number | PaletteKey>;

const RAD = Math.PI / 180;

/** Unit vector from the camera toward the centre of the glow. */
export function glowDirection(elevationDeg: number = GLOW.elevationDeg): Vec3 {
  const e = elevationDeg * RAD;
  return [0, Math.sin(e), -Math.cos(e)];
}

/** The stars: where they may appear, how large they are drawn and how they twinkle. */
export const STARS = {
  colour: 'star',
  count: 400,
  /** No star below this elevation, degrees: the low sky is too bright for them. */
  minElevationDeg: 6,
  /** Stars reach full brightness at this elevation, degrees, rising from none at the minimum. */
  fullElevationDeg: 28,
  /** Drawn size, CSS pixels. */
  minSize: 1,
  maxSize: 2,
  /** Seconds for one slow twinkle, and how much brightness it takes away at most (0 to 1). */
  twinklePeriod: 5,
  twinkleDepth: 0.35,
} as const satisfies Record<string, number | PaletteKey>;

export interface Starfield {
  /** xyz per star, on the unit sphere. */
  positions: Float32Array;
  /** Drawn size per star, CSS pixels. */
  sizes: Float32Array;
  /** Where each star is in its twinkle, radians. */
  phases: Float32Array;
}

/** Small, fast, seedable PRNG (mulberry32): same seed, same sky. Returns values in [0, 1). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * `count` stars spread evenly over the part of the sky above `STARS.minElevationDeg`. Most are
 * small and a few are large. The same seed always gives the same sky.
 */
export function createStarfield(count: number = STARS.count, seed = 1): Starfield {
  const rand = seededRandom(seed);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const floor = Math.sin(STARS.minElevationDeg * RAD);
  for (let i = 0; i < count; i++) {
    // Even over the cap: uniform in height and in bearing.
    const y = floor + (1 - floor) * rand();
    const bearing = 2 * Math.PI * rand();
    const r = Math.sqrt(1 - y * y);
    positions[i * 3] = r * Math.cos(bearing);
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = r * Math.sin(bearing);
    sizes[i] = STARS.minSize + (STARS.maxSize - STARS.minSize) * rand() ** 3;
    phases[i] = 2 * Math.PI * rand();
  }
  return { positions, sizes, phases };
}

/** One lobe of light low in the sky toward −Z, shaped as `GLOW` is. */
export interface GlowLobe {
  colour: PaletteKey;
  elevationDeg: number;
  widthDeg: number;
  spread: number;
  strength: number;
}

/** Unit vector toward a point of the sky: `bearingDeg` from −Z toward +X, `elevationDeg` up. */
export function skyDirection(bearingDeg: number, elevationDeg: number): Vec3 {
  const b = bearingDeg * RAD;
  const e = elevationDeg * RAD;
  return [Math.sin(b) * Math.cos(e), Math.sin(e), -Math.cos(b) * Math.cos(e)];
}

/**
 * The afterglow sky, the lit look's: the same blues overhead, with the last of the sunset behind
 * the name sign. Three lobes of light lie along the horizon toward −Z, each inside the one
 * before: a wide violet, a rose, and an ember core. Thin streaks of cloud catch the light near
 * it and stand dark against the sky away from it, and a crescent moon hangs to the east.
 */
export const AFTERGLOW = {
  /** Widest first; each is laid over the ones before it. */
  lobes: [
    { colour: 'skyViolet', elevationDeg: 3, widthDeg: 70, spread: 2.9, strength: 0.6 },
    { colour: 'skyRose', elevationDeg: 0, widthDeg: 30, spread: 4.6, strength: 0.85 },
    { colour: 'skyEmber', elevationDeg: 1.5, widthDeg: 15, spread: 5, strength: 0.95 },
  ],
  /** The lobe whose reach decides how much of the sunset a cloud catches. */
  litBy: 1,
  clouds: {
    lit: 'cloudLit',
    dark: 'cloudDark',
    /** Streaks appear between these elevations, degrees, fading in and out at each end. */
    minElevationDeg: 1.5,
    maxElevationDeg: 30,
    /** How many times the noise repeats round the sky, and how much flatter than wide a streak is. */
    scale: 2.4,
    stretch: 10,
    /** Share of the band left clear (0 to 1), and how soft a streak's edge is. */
    clear: 0.42,
    soft: 0.2,
    opacity: 0.9,
    /** Seconds for the cloud to drift one repeat of the noise; still under reduced motion. */
    driftPeriod: 900,
  },
  moon: {
    colour: 'signWarm',
    bearingDeg: 34,
    elevationDeg: 21,
    /** Radius of the disc, degrees, and how far the dark disc that cuts the crescent is offset. */
    radiusDeg: 1.7,
    cutDeg: 1.0,
    /** Radius of the soft light round it, degrees, and its share at the centre. */
    haloDeg: 9,
    halo: 0.16,
  },
  stars: 900,
} as const satisfies {
  lobes: readonly GlowLobe[];
  litBy: number;
  clouds: Record<string, number | PaletteKey>;
  moon: Record<string, number | PaletteKey>;
  stars: number;
};

/** Toward the moon, and toward the middle of the dark disc that leaves its crescent facing the sunset. */
export function moonDirections(): { moon: Vec3; cut: Vec3 } {
  const { bearingDeg: b, elevationDeg: e, cutDeg } = AFTERGLOW.moon;
  const sunE = AFTERGLOW.lobes.at(-1)!.elevationDeg;
  const away = Math.hypot(b, e - sunE);
  return {
    moon: skyDirection(b, e),
    cut: skyDirection(b + (cutDeg * b) / away, e + (cutDeg * (e - sunE)) / away),
  };
}
