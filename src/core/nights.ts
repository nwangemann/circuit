import type { PaletteKey } from './palette';

/** One sky: the four gradient stops (horizon up), the light it casts, the afterglow's lobes (widest first) and the stars. */
export interface Night {
  stops: [PaletteKey, PaletteKey, PaletteKey, PaletteKey];
  light: PaletteKey;
  lobes: [PaletteKey, PaletteKey, PaletteKey];
  /** 0 to 1: how many of the stars show. */
  stars: number;
  /** The colour the whole scene's light takes under this sky; `skyTint` (white) is none. */
  tint: PaletteKey;
}

const make = (n: string, stars: number): Night => ({
  stops: [`${n}Horizon`, `${n}Low`, `${n}Mid`, `${n}High`] as Night['stops'],
  light: `${n}Light` as PaletteKey,
  lobes: [`${n}LobeA`, `${n}LobeB`, `${n}LobeC`] as Night['lobes'],
  stars,
  tint: `${n}Tint` as PaletteKey,
});

/** The seven skies, from gold light at the first role (index 0) to today's blue hour (index 6). */
export const NIGHTS: readonly Night[] = [
  make('night1', 0.05),
  make('night2', 0.15),
  make('night3', 0.3),
  make('night4', 0.5),
  make('night5', 0.7),
  make('night6', 0.85),
  {
    stops: ['skyHorizon', 'skyLow', 'skyMid', 'skyHigh'],
    light: 'skyLight',
    lobes: ['skyViolet', 'skyRose', 'skyEmber'],
    stars: 1,
    tint: 'skyTint',
  },
];

export const DAWN: Night = make('dawn', 0.1);

/**
 * Scales a linear colour in place so its luminance is 1: as a multiplier of the whole frame it
 * shifts the hue of every light and keeps the frame as bright as before. Black stays black.
 */
export function evenTint(rgb: [number, number, number]): [number, number, number] {
  const lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  if (lum <= 0) return rgb;
  rgb[0] /= lum;
  rgb[1] /= lum;
  rgb[2] /= lum;
  return rgb;
}

/** Seconds a sky takes to change into the next. */
export const NIGHT_EASE = 1.2;

/** The night for lap `stopIndex` of `count`: spread across the seven, the last stop always night 7. */
export function nightFor(stopIndex: number, count: number): Night {
  if (count <= 1) return NIGHTS[6]!;
  const i = Math.min(Math.max(Math.round((stopIndex / (count - 1)) * 6), 0), 6);
  return NIGHTS[i]!;
}

export const DAWN_CLOCK = { rise: 8, hold: 40, fall: 10 } as const;

/** How much brighter the sky's light on the scene is at full first light. */
export const DAWN_LIFT = 1.6;

/** The sky light's multiplier at dawn `level` (0 to 1): 1 at night, `DAWN_LIFT` at full dawn. */
export function dawnLift(level: number): number {
  return 1 + (DAWN_LIFT - 1) * Math.min(1, Math.max(0, level));
}

const smooth = (x: number) => x * x * (3 - 2 * x);

/** How much of the dawn shows `seconds` after it starts: eased up, held, eased down, else 0. */
export function dawnLevel(seconds: number): number {
  const { rise, hold, fall } = DAWN_CLOCK;
  if (seconds <= 0 || seconds >= rise + hold + fall) return 0;
  if (seconds < rise) return smooth(seconds / rise);
  if (seconds <= rise + hold) return 1;
  return smooth(1 - (seconds - rise - hold) / fall);
}
