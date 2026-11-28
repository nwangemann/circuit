import { CanvasTexture, SRGBColorSpace } from 'three';
import { SIGN_TEXT, cellUv, fitLabel, packCells, powerOfTwo, type CellUv } from '../core/signs.ts';

/** One label: its text, the size of its cell in pixels, and its colours. */
export interface SignLabel {
  text: string;
  width: number;
  height: number;
  colour: string;
  background: string;
}

export interface SignAtlas {
  texture: CanvasTexture;
  /** Each label's place in the texture, in the order the labels were given. */
  uvs: CellUv[];
}

const font = (px: number) => `${SIGN_TEXT.weight} ${px}px ${SIGN_TEXT.font}`;

/**
 * Draws labels into one canvas and returns it as a texture with each label's texture
 * coordinates, so many boards share one texture and one draw call. Text is centred in its cell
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
      ctx.font = font(SIGN_TEXT.measureAt);
      const size = fitLabel(ctx.measureText(label.text).width, cell.width, cell.height);
      ctx.font = font(size);
      ctx.fillStyle = label.colour;
      // Centre the ink, not the line box: capitals and digits have no descent.
      const m = ctx.measureText(label.text);
      const shift = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      ctx.fillText(label.text, cell.x + cell.width / 2, cell.y + cell.height / 2 + shift);
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, uvs: cells.map((c) => cellUv(c, canvas.width, canvas.height)) };
}
