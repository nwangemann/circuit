import { CanvasTexture, EquirectangularReflectionMapping, SRGBColorSpace } from 'three';
import { PALETTE } from '../core/palette.ts';

let made: CanvasTexture | null = null;

const WIDTH = 256;
const HEIGHT = 128;

/**
 * What a glossy surface mirrors: a small painted picture of the whole sky and ground, as the
 * lit look's afterglow has it. Deep blue overhead down to the teal horizon, the dark ground
 * below, the sunset low toward −Z (behind the name sign), and a ring of warm lamps. Painted once
 * on a canvas, laid out by bearing across and elevation up, and shared; it lives as long as the
 * page, so it is never disposed.
 */
export function environmentTexture(): CanvasTexture {
  if (made) return made;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const horizon = HEIGHT / 2;
    const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, PALETTE.skyHigh);
    sky.addColorStop(0.3, PALETTE.skyMid);
    sky.addColorStop(0.46, PALETTE.skyViolet);
    sky.addColorStop(0.5, PALETTE.skyHorizon);
    sky.addColorStop(0.52, PALETTE.tarmac);
    sky.addColorStop(1, PALETTE.tire);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    // The sunset: −Z is a quarter of the way across. Wide and low.
    ctx.save();
    ctx.translate(WIDTH / 4, horizon);
    ctx.scale(1, 0.28);
    const sun = ctx.createRadialGradient(0, 0, 0, 0, 0, WIDTH / 4);
    sun.addColorStop(0, PALETTE.skyEmber);
    sun.addColorStop(0.35, PALETTE.skyRose);
    sun.addColorStop(1, 'rgba(255, 79, 139, 0)');
    ctx.fillStyle = sun;
    ctx.beginPath();
    ctx.arc(0, 0, WIDTH / 4, Math.PI, 2 * Math.PI);
    ctx.fill();
    ctx.restore();
    // Lamps all round, a little above the horizon.
    ctx.fillStyle = PALETTE.signWarm;
    for (let i = 0; i < 10; i++) ctx.fillRect((i + 0.5) * (WIDTH / 10), horizon - 16, 3, 3);
  }
  made = new CanvasTexture(canvas);
  made.mapping = EquirectangularReflectionMapping;
  made.colorSpace = SRGBColorSpace;
  return made;
}
