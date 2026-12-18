import { BufferGeometry, Float32BufferAttribute } from 'three';

/** Paint on the tarmac lies this high, and is pulled toward the camera in depth over the track. */
export const PAINT_Y = 0.03;
export const PAINT_OFFSET = -6;

/** A row of arrowheads painted across the road, pointing along +Z. */
export interface Arrowheads {
  /** Each one: how wide, how far its point leads its ends, and how thick its arms are. */
  width: number;
  lead: number;
  arm: number;
  /** Where each one's ends are, as z. */
  at: readonly number[];
}

/** A flat-shaded geometry from corner points, three to a triangle. */
export function fromTriangles(points: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Adds a four-sided patch facing up, at the height `y(z)` gives. Its `[x, z]` corners go round
 * from +X toward −X by way of larger z.
 */
export function patch(
  points: number[],
  corners: [number, number][],
  y: (z: number) => number,
): void {
  for (const i of [0, 2, 1, 0, 3, 2]) {
    const [x, z] = corners[i]!;
    points.push(x, y(z), z);
  }
}

/** Adds the arrowheads' two arms each, lying on the surface `y`. */
export function arrowheads(points: number[], heads: Arrowheads, y: (z: number) => number): void {
  const half = heads.width / 2;
  for (const ends of heads.at) {
    const tip = ends + heads.lead;
    for (const side of [1, -1]) {
      const arm: [number, number][] = [
        [side * half, ends],
        [side * half, ends + heads.arm],
        [0, tip + heads.arm],
        [0, tip],
      ];
      patch(points, side > 0 ? arm : arm.toReversed(), y);
    }
  }
}
