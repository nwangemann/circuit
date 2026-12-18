import { BufferAttribute, BufferGeometry } from 'three';
import type { FlatMesh } from '../core/ribbon.ts';

/** A flat mesh from `core/ribbon.ts` as a geometry, with every normal straight up. */
export function toGeometry(m: FlatMesh): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.positions, 3));
  const normals = new Float32Array(m.positions.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  g.setAttribute('normal', new BufferAttribute(normals, 3));
  g.setIndex(new BufferAttribute(m.indices, 1));
  g.computeBoundingSphere();
  return g;
}
