/**
 * Whether the car carries its lights (the rear bar, the lit wing edges, the glow on the road and
 * the light trails): `?car=lit` in the address. A trial of the look; off without it.
 */
export const CAR_LIT = new URLSearchParams(window.location.search).get('car') === 'lit';
