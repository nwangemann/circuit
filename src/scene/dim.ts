import type { BufferGeometry } from 'three';

/** A light that is off in the opening show still shows this share of its colour. */
export const OFF = 0.04;

/** How bright a light at `level` (0 to 1, or a little over as it flares) is drawn. */
export const lift = (level: number): number => OFF + (1 - OFF) * level;

/**
 * Writes a geometry's vertex colours as `lit` (its colours fully lit) times `level`, for
 * `count` vertices from `first` (all of them by default).
 */
export function dimColours(
  geometry: BufferGeometry,
  lit: Float32Array,
  level: number,
  first = 0,
  count = lit.length / 3 - first,
): void {
  const colours = geometry.getAttribute('color');
  for (let v = first; v < first + count; v++) {
    colours.setXYZ(v, lit[v * 3]! * level, lit[v * 3 + 1]! * level, lit[v * 3 + 2]! * level);
  }
  colours.needsUpdate = true;
}
