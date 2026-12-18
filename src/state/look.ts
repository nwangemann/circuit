import { QUALITY_OF } from './tier.ts';

/** Whether the page was opened with `?look`: the lit look under trial (bloom, tone curve). */
export const LOOK_ON = new URLSearchParams(window.location.search).has('look');

/** The lit look's post-processing and lit air: `?look` and a tier that draws them. */
export const LIT = LOOK_ON && QUALITY_OF.lit;

/** The wet tarmac of the lit look: drawn when the tier gives the mirror a size. */
export const WET_ON = LIT && QUALITY_OF.mirrorScale > 0;

/** The patterned grass of the lit look: every tier but the lowest. */
export const GRASS_ON = LIT && QUALITY_OF.grass !== 'flat';

/** Whether the page was opened with `?landing`: the landing under trial is the default view. */
export const LANDING_ON = new URLSearchParams(window.location.search).has('landing');
