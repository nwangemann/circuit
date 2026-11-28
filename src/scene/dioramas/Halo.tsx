import { AdditiveBlending, CanvasTexture } from 'three';
import { PALETTE } from '../../core/palette.ts';

let texture: CanvasTexture | null = null;

/** A soft round glow, white at the centre and clear at the edge; made once and shared. */
function glow(): CanvasTexture {
  if (texture) return texture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.35, 'rgba(255, 255, 255, 0.4)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  texture = new CanvasTexture(canvas);
  return texture;
}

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
        map={glow()}
        color={color}
        opacity={opacity}
        blending={AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </sprite>
  );
}
