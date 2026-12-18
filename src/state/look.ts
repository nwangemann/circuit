/** Whether the page was opened with `?look`: the lit look under trial (bloom, tone curve). */
export const LOOK_ON = new URLSearchParams(window.location.search).has('look');

/** The wet tarmac of the lit look. `?wet=off` leaves it dry, to compare. */
export const WET_ON = LOOK_ON && new URLSearchParams(window.location.search).get('wet') !== 'off';

/** The patterned, wet grass of the lit look. `?grass=off` leaves it one flat green, to compare. */
export const GRASS_ON =
  LOOK_ON && new URLSearchParams(window.location.search).get('grass') !== 'off';

/** Whether the page was opened with `?landing`: the landing under trial is the default view. */
export const LANDING_ON = new URLSearchParams(window.location.search).has('landing');
