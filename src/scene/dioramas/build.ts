import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  IcosahedronGeometry,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three';
import { PALETTE, type PaletteKey } from '../../core/palette.ts';

/**
 * Building the project models from simple shapes, copied from trail with them. A model is a
 * list of parts (a shape, where it goes, its colour); `merge` bakes the list into one geometry
 * with a colour per vertex, so a model is a draw call or two however many pieces it has. (The
 * rest of this scene uses `mergeParts.ts`; the models keep the helpers they were written with.)
 */
export type V3 = readonly [number, number, number];

export interface Part {
  geometry: BufferGeometry;
  matrix: Matrix4;
  color: PaletteKey;
}

const UNIT_BOX = new BoxGeometry(1, 1, 1);
const ZERO: V3 = [0, 0, 0];
const ONE: V3 = [1, 1, 1];

function place(at: V3, rot: V3 = ZERO, scale: V3 = ONE): Matrix4 {
  return new Matrix4().compose(
    new Vector3(at[0], at[1], at[2]),
    new Quaternion().setFromEuler(new Euler(rot[0], rot[1], rot[2])),
    new Vector3(scale[0], scale[1], scale[2]),
  );
}

/** Any geometry as a part: placed at `at`, turned by `rot`, stretched by `scale`. */
export function part(
  geometry: BufferGeometry,
  at: V3,
  color: PaletteKey,
  rot?: V3,
  scale?: V3,
): Part {
  return { geometry, matrix: place(at, rot, scale), color };
}

/** A thin square rod from `from` to `to`. */
export function rod(from: V3, to: V3, thickness: number, color: PaletteKey): Part {
  const a = new Vector3(from[0], from[1], from[2]);
  const b = new Vector3(to[0], to[1], to[2]);
  const along = b.clone().sub(a);
  const length = along.length();
  const matrix = new Matrix4().compose(
    a.add(b).multiplyScalar(0.5),
    new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), along.normalize()),
    new Vector3(thickness, thickness, length),
  );
  return { geometry: UNIT_BOX, matrix, color };
}

/** A box `size` (width, height, depth) with its centre at `at`. */
export function box(size: V3, at: V3, color: PaletteKey, rot?: V3): Part {
  return { geometry: UNIT_BOX, matrix: place(at, rot, size), color };
}

/** A cylinder standing on end (before `rot`), centre at `at`. Unequal radii give a taper. */
export function cyl(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  at: V3,
  color: PaletteKey,
  rot?: V3,
  segments = 8,
): Part {
  return {
    geometry: new CylinderGeometry(radiusTop, radiusBottom, height, segments),
    matrix: place(at, rot),
    color,
  };
}

/** A ring (a torus) of `radius` with a round section of `tube`, lying flat before `rot`. */
export function ring(radius: number, tube: number, at: V3, color: PaletteKey, rot?: V3): Part {
  const geometry = new TorusGeometry(radius, tube, 5, 14).rotateX(Math.PI / 2);
  return { geometry, matrix: place(at, rot), color };
}

/** A cone or, with four sides, a pyramid: `width` across, base centre at `at`. */
export function cone(
  width: number,
  height: number,
  at: V3,
  color: PaletteKey,
  sides = 4,
  rot?: V3,
): Part {
  const geometry = new ConeGeometry(width / 2, height, sides).translate(0, height / 2, 0);
  if (sides === 4) geometry.rotateY(Math.PI / 4);
  return { geometry, matrix: place(at, rot), color };
}

/** A faceted ball of `radius`, centre at `at`; `scale` squashes it. */
export function ball(radius: number, at: V3, color: PaletteKey, scale?: V3, detail = 1): Part {
  return {
    geometry: new IcosahedronGeometry(radius, detail),
    matrix: place(at, ZERO, scale),
    color,
  };
}

/**
 * A triangular prism: a gable `width` wide and `height` high, running `depth` along Z, with
 * the middle of its base at `at`. A pennant.
 */
export function prism(
  width: number,
  height: number,
  depth: number,
  at: V3,
  color: PaletteKey,
  rot?: V3,
): Part {
  const w = width / 2;
  const d = depth / 2;
  const h = height;
  // prettier-ignore
  const p = [
    -w, 0, d,   w, 0, d,   0, h, d,          // front
     w, 0, -d, -w, 0, -d,  0, h, -d,         // back
     w, 0, d,   w, 0, -d,  0, h, -d,         // right slope
     w, 0, d,   0, h, -d,  0, h, d,
    -w, 0, -d, -w, 0, d,   0, h, d,          // left slope
    -w, 0, -d,  0, h, d,   0, h, -d,
    -w, 0, -d,  w, 0, -d,  w, 0, d,          // base
    -w, 0, -d,  w, 0, d,  -w, 0, d,
  ];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  geometry.computeVertexNormals();
  return { geometry, matrix: place(at, rot), color };
}

/** Bakes parts into one geometry: positions, normals and a colour per vertex. */
export function merge(parts: readonly Part[]): BufferGeometry {
  const pieces = parts.map((p) => {
    const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    return g.applyMatrix4(p.matrix);
  });
  const count = pieces.reduce((n, g) => n + g.getAttribute('position').count, 0);
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  const c = new Color();
  let offset = 0;
  pieces.forEach((g, i) => {
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    c.set(PALETTE[parts[i]!.color]);
    for (let v = 0; v < pos.count; v++) {
      const o = (offset + v) * 3;
      position[o] = pos.getX(v);
      position[o + 1] = pos.getY(v);
      position[o + 2] = pos.getZ(v);
      normal[o] = nor.getX(v);
      normal[o + 1] = nor.getY(v);
      normal[o + 2] = nor.getZ(v);
      color[o] = c.r;
      color[o + 1] = c.g;
      color[o + 2] = c.b;
    }
    offset += pos.count;
  });
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(position, 3));
  out.setAttribute('normal', new BufferAttribute(normal, 3));
  out.setAttribute('color', new BufferAttribute(color, 3));
  return out;
}

/** Lit by the scene's lights, flat-shaded, coloured per vertex: every solid thing. */
export const LIT = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
/** Unlit, coloured per vertex: things that glow. */
export const GLOW = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
