import { CanvasTexture, SRGBColorSpace } from 'three';
import { SIGN_TEXT, cellUv, fitLabel, packCells, powerOfTwo, type CellUv } from '../core/signs.ts';

/** One label: its text, the size of its cell in pixels, and its colors. */
export interface SignLabel {
  text: string;
  width: number;
  height: number;
  colour: string;
  background: string;
  /** Smaller lines under the text, in `subColour` (default `colour`). */
  sub?: readonly string[];
  subColour?: string;
}

export interface SignAtlas {
  texture: CanvasTexture;
  /** Each label's place in the texture, in the order the labels were given. */
  uvs: CellUv[];
}

/** One line of text, centered in a box and fitted to it. */
function line(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  colour: string,
  weight: number = SIGN_TEXT.weight,
): void {
  ctx.font = `${weight} ${SIGN_TEXT.measureAt}px ${SIGN_TEXT.font}`;
  const size = fitLabel(ctx.measureText(text).width, width, height);
  ctx.font = `${weight} ${size}px ${SIGN_TEXT.font}`;
  ctx.fillStyle = colour;
  // Center the ink, not the line box: capitals and digits have no descent.
  const m = ctx.measureText(text);
  const shift = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  ctx.fillText(text, x + width / 2, y + height / 2 + shift);
}

/**
 * Draws labels into one canvas and returns it as a texture with each label's texture
 * coordinates, so many boards share one texture and one draw call. Text is centered in its cell
 * and fitted to it (`core/signs.ts`). The caller owns the texture and disposes it on unmount.
 */
export function signAtlas(labels: readonly SignLabel[], atlasWidth = 1024): SignAtlas {
  const { cells, height } = packCells(labels, atlasWidth);
  const canvas = document.createElement('canvas');
  canvas.width = atlasWidth;
  canvas.height = powerOfTwo(height);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    labels.forEach((label, i) => {
      const cell = cells[i]!;
      ctx.fillStyle = label.background;
      ctx.fillRect(cell.x, cell.y, cell.width, cell.height);
      const sub = label.sub ?? [];
      // With lines under it, the text takes the upper half of the cell and they share the rest.
      const mainHeight = sub.length > 0 ? cell.height * 0.5 : cell.height;
      line(ctx, label.text, cell.x, cell.y, cell.width, mainHeight, label.colour);
      const rowHeight = (cell.height - mainHeight) / Math.max(sub.length, 1);
      sub.forEach((text, k) => {
        const y = cell.y + mainHeight + rowHeight * k;
        line(ctx, text, cell.x, y, cell.width, rowHeight, label.subColour ?? label.colour, 600);
      });
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, uvs: cells.map((c) => cellUv(c, canvas.width, canvas.height)) };
}
