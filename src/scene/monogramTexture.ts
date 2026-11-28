import { CanvasTexture, SRGBColorSpace } from 'three';
import { PROFILE } from '../content/resume.ts';
import { MONOGRAM, fitFontSize, initials } from '../core/monogram.ts';
import { PALETTE } from '../core/palette.ts';

let cached: CanvasTexture | null = null;

const font = (px: number) => `${MONOGRAM.weight} ${px}px ${MONOGRAM.font}`;

function draw(): HTMLCanvasElement {
  const side = MONOGRAM.size;
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = PALETTE.livery;
  ctx.beginPath();
  ctx.roundRect(0, 0, side, side, MONOGRAM.corner * side);
  ctx.fill();

  const text = initials(PROFILE.name);
  ctx.font = font(100);
  const size = fitFontSize(ctx.measureText(text).width, 100, side);
  ctx.font = font(size);
  ctx.fillStyle = PALETTE.carDark;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  // Centre the letters' ink, not their line box: capitals have no descent.
  const m = ctx.measureText(text);
  const inkHeight = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  ctx.fillText(text, side / 2, (side + inkHeight) / 2 - m.actualBoundingBoxDescent);
  return canvas;
}

/**
 * The monogram (`core/monogram.ts`) as one texture, drawn on first use and shared by everything
 * that wears it: the car's nose now, the gantry and the garage's fascia later. It lives as long
 * as the page, so it is never disposed.
 */
export function monogramTexture(): CanvasTexture {
  if (cached) return cached;
  cached = new CanvasTexture(draw());
  cached.colorSpace = SRGBColorSpace;
  cached.anisotropy = 4;
  return cached;
}
