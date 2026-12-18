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

/** Two flat meshes as one, for one draw call. */
export function joined(a: FlatMesh, b: FlatMesh): FlatMesh {
  const positions = new Float32Array(a.positions.length + b.positions.length);
  positions.set(a.positions);
  positions.set(b.positions, a.positions.length);
  const indices = new Uint32Array(a.indices.length + b.indices.length);
  indices.set(a.indices);
  const shift = a.positions.length / 3;
  for (let i = 0; i < b.indices.length; i++) indices[a.indices.length + i] = b.indices[i]! + shift;
  return { positions, indices };
}

/**
 * The triangles of a flat mesh whose middle passes `keep`, with the vertices they use: a part
 * of the track ribbon, for one.
 */
export function keepWhere(m: FlatMesh, keep: (x: number, z: number) => boolean): FlatMesh {
  const remap = new Map<number, number>();
  const positions: number[] = [];
  const indices: number[] = [];
  for (let t = 0; t < m.indices.length; t += 3) {
    let x = 0;
    let z = 0;
    for (let k = 0; k < 3; k++) {
      const v = m.indices[t + k]! * 3;
      x += m.positions[v]! / 3;
      z += m.positions[v + 2]! / 3;
    }
    if (!keep(x, z)) continue;
    for (let k = 0; k < 3; k++) {
      const v = m.indices[t + k]!;
      let to = remap.get(v);
      if (to === undefined) {
        to = positions.length / 3;
        remap.set(v, to);
        positions.push(m.positions[v * 3]!, m.positions[v * 3 + 1]!, m.positions[v * 3 + 2]!);
      }
      indices.push(to);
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

/** A box to outline: its centre and the heading its long sides follow. */
export interface Placed {
  x: number;
  z: number;
  heading: number;
}

/**
 * Painted outlines of rectangles `2 × halfAcross` wide and `2 × halfAlong` long, along each
 * box's heading, with lines `line` wide inside the edge, at height `y`: four strips per box, all
 * in one mesh. Heading 0 faces +Z and grows toward +X.
 */
export function boxOutlines(
  boxes: readonly Placed[],
  halfAcross: number,
  halfAlong: number,
  line: number,
  y: number,
): FlatMesh {
  const positions = new Float32Array(boxes.length * 4 * 4 * 3);
  const indices = new Uint32Array(boxes.length * 4 * 6);
  // Each strip as [minAcross, maxAcross, minAlong, maxAlong] in the square's own frame.
  const w = halfAcross;
  const l = halfAlong;
  const strips = [
    [-w, w, l - line, l],
    [-w, w, -l, -l + line],
    [-w, -w + line, -l + line, l - line],
    [w - line, w, -l + line, l - line],
  ] as const;
  let v = 0;
  let k = 0;
  for (const s of boxes) {
    // Along is the heading, (sin h, cos h); across is the left of it, (cos h, −sin h).
    const ax = Math.sin(s.heading);
    const az = Math.cos(s.heading);
    const cx = Math.cos(s.heading);
    const cz = -Math.sin(s.heading);
    for (const [a0, a1, l0, l1] of strips) {
      const corner = (across: number, along: number) => {
        positions.set([s.x + cx * across + ax * along, y, s.z + cz * across + az * along], v * 3);
        v++;
      };
      const first = v;
      corner(a0, l0);
      corner(a1, l0);
      corner(a1, l1);
      corner(a0, l1);
      indices.set([first, first + 2, first + 1, first, first + 3, first + 2], k);
      k += 6;
    }
  }
  return { positions, indices };
}

/** A point on the ground, metres. */
export interface GroundPoint {
  x: number;
  z: number;
}

/** The unit vector a heading faces along. */
const ahead = (h: number) => ({ x: Math.sin(h), z: Math.cos(h) });

/**
 * The centre line of a path that starts at `from`, runs `before` metres along its heading,
 * turns through `turn` radians on a circle of `radius` (negative turns right, as steering
 * right makes the heading smaller), then runs `after` metres more. The arc is cut into `steps`
 * pieces. Heading 0 faces +Z and grows toward +X.
 */
export function turnPath(
  from: Placed,
  { before, radius, turn, after }: { before: number; radius: number; turn: number; after: number },
  steps: number,
): GroundPoint[] {
  const f = ahead(from.heading);
  const start = { x: from.x + f.x * before, z: from.z + f.z * before };
  const points: GroundPoint[] = [{ x: from.x, z: from.z }, start];
  // The left of the heading is (cos h, −sin h); the turn's centre is on the side it turns to.
  const side = Math.sign(turn);
  const centre = {
    x: start.x + side * Math.cos(from.heading) * radius,
    z: start.z - side * Math.sin(from.heading) * radius,
  };
  for (let i = 1; i <= steps; i++) {
    const h = from.heading + (turn * i) / steps;
    points.push({
      x: centre.x - side * Math.cos(h) * radius,
      z: centre.z + side * Math.sin(h) * radius,
    });
  }
  const end = points.at(-1)!;
  const g = ahead(from.heading + turn);
  points.push({ x: end.x + g.x * after, z: end.z + g.z * after });
  return points;
}

/**
 * A painted arrow along a path: a shaft `2 × halfWidth` wide along `path`, and a triangular
 * head `2 × headHalfWidth` across and `headLength` long beyond its last point, at height `y`.
 * Every triangle faces up.
 */
export function arrowMesh(
  path: readonly GroundPoint[],
  {
    halfWidth,
    headHalfWidth,
    headLength,
  }: { halfWidth: number; headHalfWidth: number; headLength: number },
  y: number,
): FlatMesh {
  const n = path.length;
  const positions: number[] = [];
  const indices: number[] = [];
  const direction = (i: number) => {
    const a = path[Math.max(0, i - 1)]!;
    const b = path[Math.min(n - 1, i + 1)]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
  };
  for (let i = 0; i < n; i++) {
    const p = path[i]!;
    const d = direction(i);
    // Left of the direction of travel: (d.z, −d.x) in x, z.
    positions.push(p.x + d.z * halfWidth, y, p.z - d.x * halfWidth);
    positions.push(p.x - d.z * halfWidth, y, p.z + d.x * halfWidth);
    if (i > 0) {
      const l0 = (i - 1) * 2;
      indices.push(l0, l0 + 1, l0 + 2, l0 + 1, l0 + 3, l0 + 2);
    }
  }
  const last = path[n - 1]!;
  const d = direction(n - 1);
  const base = positions.length / 3;
  positions.push(last.x + d.z * headHalfWidth, y, last.z - d.x * headHalfWidth);
  positions.push(last.x - d.z * headHalfWidth, y, last.z + d.x * headHalfWidth);
  positions.push(last.x + d.x * headLength, y, last.z + d.z * headLength);
  indices.push(base, base + 1, base + 2);
  const mesh = { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
  // Wind every triangle anticlockwise seen from above, whichever way the path runs.
  for (let t = 0; t < indices.length / 3; t++) {
    if (faceUp(mesh, t) < 0) {
      const k = t * 3;
      [mesh.indices[k + 1], mesh.indices[k + 2]] = [mesh.indices[k + 2]!, mesh.indices[k + 1]!];
    }
  }
  return mesh;
}
