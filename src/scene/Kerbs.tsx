import { useLayoutEffect, useMemo, useRef } from 'react';
import { Object3D, type InstancedMesh } from 'three';
import { KERB, kerbPieces, type KerbPiece } from '../core/kerbs.ts';
import { PALETTE } from '../core/palette.ts';

function place(mesh: InstancedMesh | null, pieces: readonly KerbPiece[]) {
  if (!mesh) return;
  const dummy = new Object3D();
  pieces.forEach((p, i) => {
    dummy.position.set(p.x, KERB.height / 2, p.z);
    dummy.rotation.set(0, p.heading, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

/**
 * The kerbs (`core/kerbs.ts`): red and white blocks end to end along the inside of every tight
 * corner, just outside the tarmac. One instanced mesh per colour, so two draw calls in all.
 */
export function Kerbs() {
  const [red, white] = useMemo(() => {
    const all = kerbPieces();
    return [all.filter((p) => p.colour === 0), all.filter((p) => p.colour === 1)] as const;
  }, []);
  const redMesh = useRef<InstancedMesh>(null);
  const whiteMesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    place(redMesh.current, red);
    place(whiteMesh.current, white);
  }, [red, white]);

  return (
    <>
      <instancedMesh ref={redMesh} args={[undefined, undefined, red.length]}>
        <boxGeometry args={[KERB.width, KERB.height, KERB.length]} />
        <meshLambertMaterial color={PALETTE.kerbRed} />
      </instancedMesh>
      <instancedMesh ref={whiteMesh} args={[undefined, undefined, white.length]}>
        <boxGeometry args={[KERB.width, KERB.height, KERB.length]} />
        <meshLambertMaterial color={PALETTE.kerbWhite} />
      </instancedMesh>
    </>
  );
}
