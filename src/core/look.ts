import type { PaletteKey } from './palette.ts';

/**
 * The numbers of the lit look: how much light bleeds from bright things (bloom), the curve that
 * brings very bright colours back into range, and the darkening toward the picture's corners.
 * Pure data and maths; `scene/Look.tsx` draws with them.
 */
export const LOOK = {
  /** Unlit (self-lit) colours are drawn this many times brighter, so they are what blooms. */
  boost: 2.2,
  /** A pixel bleeds light when its strongest channel passes this, easing in over `thresholdSoft`. */
  threshold: 1.1,
  thresholdSoft: 0.5,
  /** How strong the bleed is, and how far it spreads (0 to 1). */
  strength: 0.28,
  radius: 0.45,
  /** Linear values up to the knee are shown unchanged; above it they ease toward 1. */
  knee: 0.6,
  /** How much the corners darken (0 none), from this distance from the centre to that one. */
  vignette: 0.42,
  vignetteFrom: 0.32,
  vignetteTo: 0.9,
} as const;

/**
 * The tone curve, on one linear colour channel. Identity up to `knee`, so every lit surface
 * keeps the colour the palette gives it; above the knee it bends smoothly and never reaches 1,
 * so a boosted lamp keeps a trace of its colour instead of clipping to white.
 */
export function shoulder(x: number, knee: number = LOOK.knee): number {
  if (x <= knee) return x;
  const room = 1 - knee;
  return knee + room * (1 - Math.exp(-(x - knee) / room));
}

/** How much of the light is kept at `d` from the picture's centre (in UV units, 0 to about 0.71). */
export function vignetteAt(d: number): number {
  const t = Math.min(
    1,
    Math.max(0, (d - LOOK.vignetteFrom) / (LOOK.vignetteTo - LOOK.vignetteFrom)),
  );
  return 1 - LOOK.vignette * t * t * (3 - 2 * t);
}

/**
 * The wet tarmac of the lit look: how much of what is lit the ground mirrors, and how the mirror
 * image is softened. `scene/Wet.tsx` draws with them.
 */
export const WET_LOOK = {
  /** Height of the wet surface, between the tarmac (0.02) and the paint (0.03), metres. */
  y: 0.025,
  /** Share of the light mirrored looking straight down, and how much more at a grazing angle. */
  facing: 0.12,
  grazing: 0.85,
  /** The mirror is drawn at this share of the picture's size. */
  scale: 0.5,
  /** How far the image smears toward the viewer, as a share of the picture's height. */
  smear: 0.045,
  /** How much ripples bend the image, and how many metres one ripple spans. */
  ripple: 0.0025,
  rippleSpan: 1.6,
  /** Patches hold more or less water: their span in metres, and the share the driest keep. */
  patchSpan: 9,
  patchDry: 0.45,
} as const;

/**
 * The share of light a wet surface mirrors when seen at `cos` (the cosine of the angle between
 * the view and straight up): `facing` from above, rising to `facing + grazing` along the ground.
 */
export function wetMirror(cos: number): number {
  const c = Math.min(1, Math.max(0, cos));
  return WET_LOOK.facing + WET_LOOK.grazing * (1 - c) ** 3;
}

/**
 * The grass of the lit look: mown in stripes, uneven in tone, and wet with dew, so it catches
 * the sky's light at a low angle and glints here and there under the floodlight. One flat
 * surface with a pattern worked out for each pixel: no picture is loaded and nothing is drawn
 * twice. Beside the tarmac the grass is darker for a short way. `scene/grassMaterial.ts` and
 * `scene/Ground.tsx` draw with them.
 */
export const GRASS_LOOK = {
  mow: {
    /** Width of one mown stripe, metres, and the bearing the stripes run along, radians. */
    width: 7,
    bearing: 0.6,
    /** How far a stripe moves the colour toward `grassLit` or `grassDark`, 0 to 1. */
    depth: 0.14,
  },
  mottle: {
    /** Broad patches: their span in metres and how far they move the colour. */
    span: 24,
    depth: 0.3,
    /** Fine patches, seen only out to `fineReach` metres from the eye. */
    fineSpan: 2.6,
    fineDepth: 0.22,
    fineReach: 70,
  },
  sheen: {
    colour: 'skyLight',
    /** Share of the light the dew sends back along the ground, and how fast it falls off above. */
    grazing: 0.2,
    power: 4,
    /** The driest patches keep this share of the sheen. */
    dry: 0.35,
  },
  glint: {
    colour: 'signWarm',
    /** One drop may sit in each cell this many metres square; this share of the cells has one. */
    cell: 0.3,
    share: 0.08,
    /** A drop's radius as a share of its cell, and the share of the light it shows. */
    radius: 0.09,
    strength: 0.55,
    /** No drops are drawn beyond this, metres from the eye. */
    reach: 55,
  },
  verge: {
    /** The darker grass beside the tarmac: how wide, how dark at the road's edge, and its height. */
    width: 2.2,
    shade: 0.38,
    y: 0.008,
  },
} as const satisfies Record<string, Record<string, number | PaletteKey>>;

/**
 * Which way the stripe over (x, z) was mown: 1 or −1, changing every `mow.width` metres across
 * the stripes.
 */
export function mowStripe(x: number, z: number): 1 | -1 {
  const { width, bearing } = GRASS_LOOK.mow;
  const across = (x * Math.cos(bearing) + z * Math.sin(bearing)) / width;
  return Math.floor(across) % 2 === 0 ? 1 : -1;
}

/**
 * The share of light wet grass sends back when seen at `cos` (the cosine of the angle between
 * the view and straight up): none from above, `sheen.grazing` along the ground.
 */
export function grassSheen(cos: number): number {
  const c = Math.min(1, Math.max(0, cos));
  return GRASS_LOOK.sheen.grazing * (1 - c) ** GRASS_LOOK.sheen.power;
}

/**
 * Light in the air, for the lit look: the cone of lit air under each floodlight, the motes in
 * it, the garage's light on the apron, and the mist over the ground. `scene/Atmosphere.tsx`
 * draws with them.
 */
export const AIR = {
  cone: {
    /** From the lamp to the cone's foot, and the foot's radius, metres. */
    length: 16,
    radius: 6,
    /** How far the cone leans toward the track for each metre it falls. */
    lean: 0.55,
    /** Brightness at the lamp; how fast it fades toward the rim and toward the foot. */
    strength: 0.16,
    edge: 1.5,
    fall: 1.4,
  },
  motes: {
    perCone: 26,
    /** Size in metres, and the most pixels one may cover however close. */
    size: 0.07,
    maxPixels: 6,
    strength: 0.9,
    /** How far a mote wanders from its place, metres. */
    drift: 0.5,
    seed: 11,
  },
  /** The garage's light on the apron, as a share of the lamp colour at the opening. */
  spill: 0.35,
  mist: {
    /** Two flat layers at these heights, this many metres square. */
    heights: [0.5, 1.1],
    size: 520,
    /** A patch's span in metres, its brightness, and its drift in metres a second. */
    span: 38,
    strength: 0.07,
    drift: 0.6,
  },
} as const;

/**
 * The road answering the car, in the lit look. A faint light runs along both edge lines the way
 * the lap is driven, as a row of short streaks, each with a bright head and a tail behind it,
 * so the direction can be read from a still. The kerb blocks beside the car brighten as it
 * passes and fade again. `scene/Ground.tsx` and `scene/Kerbs.tsx` draw with them. Under reduced
 * motion the streaks stand still and the kerbs do not change.
 */
export const ROAD = {
  light: {
    colour: 'signCool',
    /** Metres from one streak's head to the next, about; a whole number of them fits the lap. */
    spacing: 48,
    /** How far behind its head a streak fades to about a third, as a share of the spacing. */
    tail: 0.3,
    /** Metres a second: faster than the car at full speed (26), so it always runs ahead. */
    speed: 38,
    /** Share of the colour added at a head. */
    strength: 0.5,
    /** Width of the lit band, metres, centred on the edge line. */
    width: 0.3,
    /** Seconds to come up once the visitor has first driven. */
    fadeIn: 1.5,
  },
  kerbs: {
    /** A block is fully lit this near the car, metres, and untouched beyond `reach`. */
    near: 3.5,
    reach: 9,
    /** How many times brighter a fully lit block is drawn. */
    gain: 2.4,
    /** Seconds for a lit block to fall to about a third once the car has gone. */
    fade: 0.45,
    /** The car lights the kerbs in full at this speed, metres a second, and not at all at rest. */
    fullSpeed: 10,
  },
} as const satisfies {
  light: Record<string, number | PaletteKey>;
  kerbs: Record<string, number>;
};

/** How many streaks of light run round a lap of `length` metres: a whole number, at least one. */
export function streaksPerLap(length: number): number {
  return Math.max(1, Math.round(length / ROAD.light.spacing));
}

/**
 * How bright the edge light is `behind` a streak's head, as a share of the gap to the next head
 * (0 at the head, 1 just ahead of the one behind): 1 at the head, falling to 0.
 */
export function streakLevel(behind: number, tail: number = ROAD.light.tail): number {
  const b = Math.min(1, Math.max(0, behind));
  const floor = Math.exp(-1 / tail);
  return (Math.exp(-b / tail) - floor) / (1 - floor);
}

/**
 * How lit a kerb block is this frame, 0 to 1, from how lit it was, its distance from the car in
 * metres, the car's speed and the seconds since the last frame. It jumps up as the car comes by
 * and eases back down after it.
 */
export function kerbGlow(previous: number, distance: number, speed: number, dt: number): number {
  const { near, reach, fade, fullSpeed } = ROAD.kerbs;
  const t = Math.min(1, Math.max(0, (reach - distance) / (reach - near)));
  const lit = t * t * (3 - 2 * t) * Math.min(1, Math.abs(speed) / fullSpeed);
  const faded = previous * Math.exp(-dt / fade);
  const level = Math.max(lit, faded);
  return level < 0.004 ? 0 : level;
}

/**
 * The tunnel's frames (`TUNNEL` in `core/layout.ts`): each idles at `idle` of its colour, goes
 * to full when the car is within `near` metres along the lap, and falls back in `fade` seconds.
 * Under reduced motion every frame holds `still`.
 */
export const TUNNEL_LIGHT = { idle: 0.25, near: 3, fade: 0.6, still: 0.6 } as const;

/**
 * How lit a tunnel frame is this frame, from how lit it was, its distance from the car along the
 * lap in metres and the seconds since the last frame: full beside the car, then a straight fall
 * back to idle.
 */
export function tunnelGlow(previous: number, metresFromCar: number, dt: number): number {
  const { idle, near, fade } = TUNNEL_LIGHT;
  if (Math.abs(metresFromCar) <= near) return 1;
  return Math.max(idle, previous - (dt * (1 - idle)) / fade);
}
