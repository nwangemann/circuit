import { CanvasTexture } from 'three';

type Stop = readonly [offset: number, colour: string];

const made = new Map<string, CanvasTexture>();

/**
 * A radial gradient on a square canvas, drawn on first use and shared by everything that asks
 * for the same kind. Like the monogram, it lives as long as the page, so it is never disposed.
 */
function radial(kind: string, size: number, stops: readonly Stop[]): CanvasTexture {
  const cached = made.get(kind);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
    for (const [offset, colour] of stops) gradient.addColorStop(offset, colour);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  made.set(kind, texture);
  return texture;
}

/** A soft round glow, white at the centre and clear at the edge; the material tints it. */
export const glowTexture = (): CanvasTexture =>
  radial('glow', 128, [
    [0, 'rgba(255, 255, 255, 1)'],
    [0.45, 'rgba(255, 255, 255, 0.5)'],
    [1, 'rgba(255, 255, 255, 0)'],
  ]);

/** The project models' halo (copied from trail): a tighter glow than `glowTexture`. */
export const haloTexture = (): CanvasTexture =>
  radial('halo', 64, [
    [0, 'rgba(255, 255, 255, 1)'],
    [0.35, 'rgba(255, 255, 255, 0.4)'],
    [1, 'rgba(255, 255, 255, 0)'],
  ]);

/** A soft fall-off for an alpha map, white in the middle and black at the rim: the car's shadow. */
export const shadowDiscTexture = (): CanvasTexture =>
  radial('shadow', 64, [
    [0, '#ffffff'],
    [0.55, '#ffffff'],
    [1, '#000000'],
  ]);
