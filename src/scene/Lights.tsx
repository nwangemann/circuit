import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Color, type DirectionalLight, type HemisphereLight } from 'three';
import { FLOODLIGHT } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { night, stepNight } from '../state/night.ts';
import { show } from '../state/overture.ts';
import { QUALITY_OF } from '../state/tier.ts';
import { useShow } from './useShow.ts';

/**
 * Intensities, for a renderer with no tone mapping. A Lambert surface shows albedo × light ×
 * intensity ÷ π (and × the cosine of the angle for the floodlight), in linear colour. With these,
 * a white top face comes to about 0.52, 0.54, 0.72 linear (bright, a little cool, not white),
 * `garageWall` on top to about #94a1c9, and `tarmac` to about #1a1d2e, still dark.
 */
const SKY_INTENSITY = 1.6;
const FLOOD_INTENSITY = 1.4;
/** The sky's share of its light before the floodlights are on, in the opening show. */
const DUSK = 0.22;
const FLOOD = new Color(PALETTE.signWarm);

/** Brings both lights up with the masts: the floodlight from nothing, the sky from dusk. */
function lightScene(sky: HemisphereLight | null, flood: DirectionalLight | null): void {
  let lit = 0;
  for (const mast of show.masts) lit += mast / show.masts.length;
  if (flood) flood.intensity = FLOOD_INTENSITY * lit;
  if (sky) sky.intensity = SKY_INTENSITY * (DUSK + (1 - DUSK) * lit);
}

/**
 * The two lights of the scene (docs/world.md, "Look"): the cool light of the blue-hour sky from
 * above, with the grass's colour from below, and one warm floodlight from high above the
 * grandstand's side. No point lights and no shadow maps; lamps and screens glow by their own
 * unlit colours.
 */
export function Lights() {
  const sky = useRef<HemisphereLight>(null);
  const flood = useRef<DirectionalLight>(null);
  // In the opening show the circuit starts as silhouettes and comes up as the masts strike.
  useShow(() => lightScene(sky.current, flood.current));
  useFrame(({ clock }, delta) => {
    stepNight(delta, clock.elapsedTime);
    sky.current?.color.copy(night.light).multiplyScalar(night.lift);
    // The lit look tints the whole frame; the flat tier has no such pass, so its floodlight does.
    if (!QUALITY_OF.lit) flood.current?.color.copy(FLOOD).multiply(night.tint);
  });
  return (
    <>
      <hemisphereLight ref={sky} args={[PALETTE.skyLight, PALETTE.grass, SKY_INTENSITY]} />
      <directionalLight
        ref={flood}
        color={PALETTE.signWarm}
        intensity={FLOOD_INTENSITY}
        position={FLOODLIGHT.from}
      />
    </>
  );
}
