/**
 * The monogram's letters: the first letter of each word of a name, upper case.
 * "Nathan Wangemann" gives "NW". Extra spaces are ignored; an empty name gives "".
 */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((word) => [...word][0] ?? '')
    .join('')
    .toUpperCase();
}

/**
 * The monogram's design, shared by the texture in the scene and the favicon: a `livery` rounded
 * square with the initials in `carDark`, bold, fitted to 70 % of the width. Sizes are fractions
 * of the square's side.
 */
export const MONOGRAM = {
  /** Side of the texture, pixels. */
  size: 256,
  /** Corner radius: 7 of 32, as the favicon. */
  corner: 7 / 32,
  /** Width the initials are fitted to. */
  fit: 0.7,
  font: "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  weight: 700,
} as const;

/**
 * The font size, in pixels, that makes text `widthAtSize` pixels wide at `atSize` px fill
 * `MONOGRAM.fit` of a square `side` pixels wide. Text width grows in step with font size.
 */
export function fitFontSize(widthAtSize: number, atSize: number, side: number): number {
  if (widthAtSize <= 0) return atSize;
  return (atSize * side * MONOGRAM.fit) / widthAtSize;
}
