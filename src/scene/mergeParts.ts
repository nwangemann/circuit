import {
  BoxGeometry,
  BufferAttribute,
  Color,
  Euler,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BoxPart } from '../core/garage.ts';
import { PALETTE } from '../core/palette.ts';

export type V3 = readonly [number, number, number];

/** One part of a merged model: a shape, its colour, and where it sits in the model. */
export interface Part {
  geometry: BufferGeometry;
  colour: string;
  at?: V3;
  rotation?: V3;
  scale?: V3;
}

const matrix = new Matrix4();
const position = new Vector3();
const turn = new Quaternion();
const euler = new Euler();
const size = new Vector3();
const colour = new Color();

/**
 * Bakes each part's place and colour into its vertices and joins them into one geometry, so a
 * model of many fixed parts costs one draw call. Draw it with a material that has
 * `vertexColors`. The parts' own geometries are consumed (disposed).
 */
export function mergeParts(parts: readonly Part[]): BufferGeometry {
  const baked = parts.map((p) => {
    const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
    p.geometry.dispose();
    position.set(...(p.at ?? [0, 0, 0]));
    turn.setFromEuler(euler.set(...(p.rotation ?? [0, 0, 0])));
    size.set(...(p.scale ?? [1, 1, 1]));
    g.applyMatrix4(matrix.compose(position, turn, size));
    colour.set(p.colour);
    const count = g.getAttribute('position').count;
    const colours = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colours.set([colour.r, colour.g, colour.b], i * 3);
    g.setAttribute('color', new BufferAttribute(colours, 3));
    return g;
  });
  const merged = mergeGeometries(baked);
  for (const g of baked) g.dispose();
  if (!merged) throw new Error('mergeParts: the parts have different attributes');
  return merged;
}

/** A box as a part: `size` (width, height, depth) with its centre at `at`. */
export const box = (dimensions: V3, at: V3, hex: string): Part => ({
  geometry: new BoxGeometry(...dimensions),
  colour: hex,
  at,
});

/** A box from the core's part lists (`core/garage.ts`, `core/bay.ts`), in its palette colour. */
export const boxFrom = (b: BoxPart): Part => box(b.size, b.at, PALETTE[b.colour]);
