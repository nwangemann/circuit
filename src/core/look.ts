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
