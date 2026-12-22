import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, Object3D, type InstancedMesh } from 'three';
import { CURB, curbPieces, type CurbPiece } from '../core/curbs.ts';
import { ROAD, curbGlow } from '../core/look.ts';
import { PALETTE } from '../core/palette.ts';
import { carPose } from '../state/carPose.ts';
import { prefersReducedMotion } from '../state/motion.ts';

function place(mesh: InstancedMesh | null, pieces: readonly CurbPiece[]) {
  if (!mesh) return;
  const dummy = new Object3D();
  pieces.forEach((p, i) => {
    dummy.position.set(p.x, CURB.height / 2, p.z);
    dummy.rotation.set(0, p.heading, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    // The instance colors exist from the first frame, so lighting a block compiles nothing.
    mesh.setColorAt(i, WHITE);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

const WHITE = new Color(1, 1, 1);
const tint = new Color();

/**
 * Lights the blocks beside the moving car and lets the ones behind it fade (`curbGlow`): each
 * block's color is multiplied through its instance color. `glow` holds how lit each one is.
 */
function answer(
  mesh: InstancedMesh | null,
  pieces: readonly CurbPiece[],
  glow: Float32Array,
  dt: number,
) {
  if (!mesh) return;
  let changed = false;
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i]!;
    const distance = Math.hypot(p.x - carPose.x, p.z - carPose.z);
    const level = curbGlow(glow[i]!, distance, carPose.speed, dt);
    if (level === glow[i]) continue;
    glow[i] = level;
    mesh.setColorAt(i, tint.setScalar(1 + (ROAD.curbs.gain - 1) * level));
    changed = true;
  }
  if (changed && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/**
 * The curbs (`core/curbs.ts`): red and white blocks end to end along the inside of every tight
 * corner, just outside the tarmac. One instanced mesh per color, so two draw calls in all.
 * With the lit look the blocks beside the car brighten as it passes (not under reduced motion).
 */
export function Curbs() {
  const [red, white] = useMemo(() => {
    const all = curbPieces();
    return [all.filter((p) => p.color === 0), all.filter((p) => p.color === 1)] as const;
  }, []);
  const redMesh = useRef<InstancedMesh>(null);
  const whiteMesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    place(redMesh.current, red);
    place(whiteMesh.current, white);
  }, [red, white]);
  const glow = useMemo(
    () => [new Float32Array(red.length), new Float32Array(white.length)] as const,
    [red, white],
  );
  useFrame((_, delta) => {
    if (prefersReducedMotion()) return;
    answer(redMesh.current, red, glow[0], delta);
    answer(whiteMesh.current, white, glow[1], delta);
  });

  return (
    <>
      <instancedMesh ref={redMesh} args={[undefined, undefined, red.length]}>
        <boxGeometry args={[CURB.width, CURB.height, CURB.length]} />
        <meshLambertMaterial color={PALETTE.curbRed} />
      </instancedMesh>
      <instancedMesh ref={whiteMesh} args={[undefined, undefined, white.length]}>
        <boxGeometry args={[CURB.width, CURB.height, CURB.length]} />
        <meshLambertMaterial color={PALETTE.curbWhite} />
      </instancedMesh>
    </>
  );
}
