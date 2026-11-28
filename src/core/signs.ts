/**
 * Labels drawn into one canvas (an atlas), as maths: how big a label's text can be in its box,
 * and where each label's cell goes. `scene/signTexture.ts` does the drawing. Used for the name
 * boards on the bays, the boards round the lap and anything else that carries a short label.
 */

/** A cell of the atlas, in pixels from its top-left corner. */
export interface Cell {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A cell as texture coordinates: `u0`, `v0` is its bottom-left, `u1`, `v1` its top-right. */
export interface CellUv {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export const SIGN_TEXT = {
  /** Text fills at most this share of its box's width and height. */
  fill: 0.82,
  /** The font size text is measured at before fitting, pixels. */
  measureAt: 100,
  font: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  weight: 700,
} as const;

/**
 * The font size, in pixels, at which text that is `measuredWidth` wide at `SIGN_TEXT.measureAt`
 * fits a box of `width` × `height` pixels: as large as the height allows, smaller if the text
 * is long. A cap height of about 0.72 of the font size is assumed for the height.
 */
export function fitLabel(measuredWidth: number, width: number, height: number): number {
  const byHeight = (height * SIGN_TEXT.fill) / 0.72;
  if (measuredWidth <= 0) return byHeight;
  const byWidth = (width * SIGN_TEXT.fill * SIGN_TEXT.measureAt) / measuredWidth;
  return Math.min(byHeight, byWidth);
}

/**
 * Lays cells of the given sizes out in rows, left to right and top to bottom, in an atlas
 * `atlasWidth` pixels wide, `gap` pixels apart (so neighbours do not bleed into each other when
 * the texture is filtered). Returns each cell in the order given, and the height used. A cell
 * wider than the atlas throws: that is a mistake in the caller's numbers.
 */
export function packCells(
  sizes: readonly { width: number; height: number }[],
  atlasWidth: number,
  gap = 2,
): { cells: Cell[]; height: number } {
  const cells: Cell[] = [];
  let x = gap;
  let y = gap;
  let rowHeight = 0;
  for (const size of sizes) {
    if (size.width + 2 * gap > atlasWidth) {
      throw new Error(`packCells: a cell ${size.width} px wide does not fit ${atlasWidth} px`);
    }
    if (x + size.width + gap > atlasWidth) {
      x = gap;
      y += rowHeight + gap;
      rowHeight = 0;
    }
    cells.push({ x, y, width: size.width, height: size.height });
    x += size.width + gap;
    rowHeight = Math.max(rowHeight, size.height);
  }
  return { cells, height: y + rowHeight + gap };
}

/** The smallest power of two that is at least `n` (textures mip-map best at these sizes). */
export function powerOfTwo(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

/** A cell's texture coordinates in an atlas of `width` × `height` pixels (v runs upward). */
export function cellUv(cell: Cell, width: number, height: number): CellUv {
  return {
    u0: cell.x / width,
    u1: (cell.x + cell.width) / width,
    v0: 1 - (cell.y + cell.height) / height,
    v1: 1 - cell.y / height,
  };
}
