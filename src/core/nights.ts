import type { PaletteKey } from './palette';

/** One sky: the four gradient stops (horizon up), the light it casts, the afterglow's lobes (widest first) and the stars. */
export interface Night {
  stops: [PaletteKey, PaletteKey, PaletteKey, PaletteKey];
  light: PaletteKey;
  lobes: [PaletteKey, PaletteKey, PaletteKey];
  /** 0 to 1: how many of the stars show. */
  stars: number;
}

const make = (n: string, stars: number): Night => ({
  stops: [`${n}Horizon`, `${n}Low`, `${n}Mid`, `${n}High`] as Night['stops'],
  light: `${n}Light` as PaletteKey,
  lobes: [`${n}LobeA`, `${n}LobeB`, `${n}LobeC`] as Night['lobes'],
  stars,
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
  },
];

export const DAWN: Night = make('dawn', 0.3);

/** Seconds a sky takes to change into the next. */
export const NIGHT_EASE = 1.2;

/** The night for lap `stopIndex` of `count`: spread across the seven, the last stop always night 7. */
export function nightFor(stopIndex: number, count: number): Night {
  if (count <= 1) return NIGHTS[6]!;
  const i = Math.min(Math.max(Math.round((stopIndex / (count - 1)) * 6), 0), 6);
  return NIGHTS[i]!;
}

export const DAWN_CLOCK = { rise: 6, hold: 30, fall: 6 } as const;

const smooth = (x: number) => x * x * (3 - 2 * x);

/** How much of the dawn shows `seconds` after it starts: eased up, held, eased down, else 0. */
export function dawnLevel(seconds: number): number {
  const { rise, hold, fall } = DAWN_CLOCK;
  if (seconds <= 0 || seconds >= rise + hold + fall) return 0;
  if (seconds < rise) return smooth(seconds / rise);
  if (seconds <= rise + hold) return 1;
  return smooth(1 - (seconds - rise - hold) / fall);
}
