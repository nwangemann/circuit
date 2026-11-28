import { useLayoutEffect, useRef } from 'react';
import { CylinderGeometry, type InstancedMesh, Matrix4 } from 'three';
import { PALETTE } from '../core/palette.ts';
import { TYRE_WALL, tyreWall, type Spot } from '../core/scatter.ts';

const matrix = new Matrix4();

/** Places one instance at each spot, standing on the ground at height `y`. */
function placeAll(mesh: InstancedMesh | null, spots: readonly Spot[], y: number): void {
  if (!mesh) return;
  spots.forEach((s, i) => mesh.setMatrixAt(i, matrix.makeTranslation(s.x, y, s.z)));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

const TYRES = tyreWall();
const BLACK_TYRES = TYRES.filter((t) => !t.white);
const WHITE_TYRES = TYRES.filter((t) => t.white);
const TYRE = new CylinderGeometry(TYRE_WALL.radius, TYRE_WALL.radius, TYRE_WALL.height, 12);

/** The tyre wall round the boundary: two instanced meshes, black and white. */
function TyreWall() {
  const black = useRef<InstancedMesh>(null);
  const white = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    placeAll(black.current, BLACK_TYRES, TYRE_WALL.height / 2);
    placeAll(white.current, WHITE_TYRES, TYRE_WALL.height / 2);
  }, []);
  return (
    <>
      <instancedMesh ref={black} args={[TYRE, undefined, BLACK_TYRES.length]}>
        <meshLambertMaterial color={PALETTE.tyre} />
      </instancedMesh>
      <instancedMesh ref={white} args={[TYRE, undefined, WHITE_TYRES.length]}>
        <meshLambertMaterial color={PALETTE.kerbWhite} />
      </instancedMesh>
    </>
  );
}

/**
 * What stands round the circuit (docs/world.md; positions from `core/scatter.ts` and
 * `core/layout.ts`): the tyre wall. Everything repeated is instanced.
 */
export function Trackside() {
  return <TyreWall />;
}
