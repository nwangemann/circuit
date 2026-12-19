import { PALETTE } from './palette.ts';

/**
 * How a livery's paint takes the light, on the car's existing body material: `gloss` is how much
 * of the painted sky the body mirrors (0 to 1, added over its own colour), and `glow` lights the
 * trim parts by this share of their own colour (0: none; above 1 the lit look blooms them).
 */
export interface Finish {
  gloss: number;
  glow: number;
}

/** A car's paint: the body, the trim, the helmet and the finish. */
export interface Livery {
  body: string;
  accent: string;
  helmet: string;
  finish: Finish;
}

/** The finish every car has had so far: a glossy body and unlit trim. */
export const GLOSSY: Finish = { gloss: 0.3, glow: 0 };

/** The visitor's car. */
export const VISITOR_LIVERY: Livery = {
  body: PALETTE.livery,
  accent: PALETTE.liveryAccent,
  helmet: PALETTE.helmet,
  finish: GLOSSY,
};

/** The AI cars', by index (`OTHER_CARS`): the first keeps the orange the one other car had. */
export const AI_LIVERIES: readonly Livery[] = [
  {
    body: PALETTE.otherLivery,
    accent: PALETTE.otherAccent,
    helmet: PALETTE.kerbWhite,
    finish: GLOSSY,
  },
  // A low gloss: the mirrored blue sky turns yellow olive.
  {
    body: PALETTE.liveryYellow,
    accent: PALETTE.liveryPlum,
    helmet: PALETTE.kerbWhite,
    finish: { gloss: 0.15, glow: 0 },
  },
  {
    body: PALETTE.liveryViolet,
    accent: PALETTE.liveryChartreuse,
    helmet: PALETTE.kerbWhite,
    finish: { gloss: 0.3, glow: 0.9 },
  },
  {
    body: PALETTE.liveryMagenta,
    accent: PALETTE.liveryGold,
    helmet: PALETTE.kerbWhite,
    finish: { gloss: 0.6, glow: 0.8 },
  },
];
