import type { PavedShape } from './layout.ts';
import type { TrackSamples } from './track.ts';

/**
 * Flat ground meshes as plain arrays: the tarmac ribbon round the lap and the paved shapes
 * beside it. Positions are `x, y, z` triples and every triangle winds anticlockwise seen from
 * above, so its face points up (+Y). The scene wraps them in a `BufferGeometry`.
 */
export interface FlatMesh {
  positions: Float32Array;
  indices: Uint32Array;
}

/**
 * A closed band round the lap, `halfWidth` either side of the centre line, at height `y`. Two
 * vertices per sample: the left edge, then the right edge.
 */
export function ribbon(track: Readonly<TrackSamples>, halfWidth: number, y: number): FlatMesh {
  return band(track, halfWidth, -halfWidth, y);
}

/**
 * A closed band round the lap between two offsets from the centre line, measured to the left of
 * the direction of travel (negative is to the right), at height `y`: an edge line, for one.
 * `left` must be greater than `right`. Two vertices per sample: the left edge, then the right.
 */
export function band(
  track: Readonly<TrackSamples>,
  left: number,
  right: number,
  y: number,
): FlatMesh {
  const { count, xz, heading } = track;
  const positions = new Float32Array(count * 2 * 3);
  const indices = new Uint32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const x = xz[i * 2]!;
    const z = xz[i * 2 + 1]!;
    const h = heading[i]!;
    // The car's left at heading h is (cos h, −sin h).
    const nx = Math.cos(h);
    const nz = -Math.sin(h);
    positions.set([x + nx * left, y, z + nz * left, x + nx * right, y, z + nz * right], i * 6);
    const l0 = i * 2;
    const r0 = l0 + 1;
    const l1 = ((i + 1) % count) * 2;
    const r1 = l1 + 1;
    indices.set([l0, r0, l1, r0, r1, l1], i * 6);
  }
  return { positions, indices };
}

/** How many sides a paved circle has. */
export const CIRCLE_SEGMENTS = 64;

/** All the paved shapes in one mesh at height `y`: a rectangle is two triangles, a circle a fan. */
export function pavedMesh(shapes: readonly PavedShape[], y: number): FlatMesh {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const s of shapes) {
    const base = positions.length / 3;
    if (s.kind === 'rect') {
      positions.push(s.minX, y, s.minZ, s.maxX, y, s.minZ, s.maxX, y, s.maxZ, s.minX, y, s.maxZ);
      indices.push(base, base + 3, base + 1, base + 1, base + 3, base + 2);
    } else {
      positions.push(s.x, y, s.z);
      for (let k = 0; k < CIRCLE_SEGMENTS; k++) {
        const a = (k / CIRCLE_SEGMENTS) * Math.PI * 2;
        positions.push(s.x + s.r * Math.cos(a), y, s.z + s.r * Math.sin(a));
      }
      for (let k = 0; k < CIRCLE_SEGMENTS; k++) {
        const a = base + 1 + k;
        const b = base + 1 + ((k + 1) % CIRCLE_SEGMENTS);
        indices.push(base, b, a);
      }
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

/** The `y` of a triangle's face normal, unnormalised: positive when it faces up. */
export function faceUp(m: FlatMesh, triangle: number): number {
  const p = m.positions;
  const [a, b, c] = [0, 1, 2].map((k) => m.indices[triangle * 3 + k]! * 3);
  const ux = p[b!]! - p[a!]!;
  const uz = p[b! + 2]! - p[a! + 2]!;
  const vx = p[c!]! - p[a!]!;
  const vz = p[c! + 2]! - p[a! + 2]!;
  // y of (u × v)
  return uz * vx - ux * vz;
}
