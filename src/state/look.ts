/** Whether the page was opened with `?look`: the lit look under trial (bloom, tone curve). */
export const LOOK_ON = new URLSearchParams(window.location.search).has('look');

/** The wet tarmac of the lit look. `?wet=off` leaves it dry, to compare. */
export const WET_ON = LOOK_ON && new URLSearchParams(window.location.search).get('wet') !== 'off';
