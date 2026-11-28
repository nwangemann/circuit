import { FLOODLIGHT } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';

/**
 * Intensities, for a renderer with no tone mapping. A Lambert surface shows albedo × light ×
 * intensity ÷ π (and × the cosine of the angle for the floodlight), in linear colour. With these,
 * a white top face comes to about 0.52, 0.54, 0.72 linear (bright, a little cool, not white),
 * `garageWall` on top to about #94a1c9, and `tarmac` to about #1a1d2e, still dark.
 */
const SKY_INTENSITY = 1.6;
const FLOOD_INTENSITY = 1.4;

/**
 * The two lights of the scene (docs/world.md, "Look"): the cool light of the blue-hour sky from
 * above, with the grass's colour from below, and one warm floodlight from high above the
 * grandstand's side. No point lights and no shadow maps; lamps and screens glow by their own
 * unlit colours.
 */
export function Lights() {
  return (
    <>
      <hemisphereLight args={[PALETTE.skyLight, PALETTE.grass, SKY_INTENSITY]} />
      <directionalLight
        color={PALETTE.signWarm}
        intensity={FLOOD_INTENSITY}
        position={FLOODLIGHT.from}
      />
    </>
  );
}
