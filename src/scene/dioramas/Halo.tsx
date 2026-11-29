import { AdditiveBlending } from 'three';
import { PALETTE } from '../../core/palette.ts';
import { haloTexture } from '../glowTexture.ts';

/**
 * The glow round a lit part of a model: a sprite that always faces the camera and adds its
 * light to what is behind it. No light source (docs/world.md, "Look"). Copied from trail.
 */
export function Halo({
  size,
  position,
  opacity = 0.5,
  color = PALETTE.lampOn,
}: {
  size: number;
  position?: readonly [number, number, number];
  opacity?: number;
  color?: string;
}) {
  return (
    <sprite
      scale={[size, size, 1]}
      {...(position ? { position: [position[0], position[1], position[2]] } : {})}
    >
      <spriteMaterial
        map={haloTexture()}
        color={color}
        opacity={opacity}
        blending={AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </sprite>
  );
}
