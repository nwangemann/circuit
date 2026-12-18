import { QUALITY_OF } from './tier.ts';

/** The lit look's post-processing and lit air (bloom, tone curve, vignette): a tier that draws them. */
export const LIT = QUALITY_OF.lit;

/** The wet tarmac of the lit look: drawn when the tier gives the mirror a size. */
export const WET_ON = LIT && QUALITY_OF.mirrorScale > 0;

/** The patterned grass of the lit look: every tier but the lowest. */
export const GRASS_ON = LIT && QUALITY_OF.grass !== 'flat';
