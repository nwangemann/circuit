import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, Object3D, type InstancedMesh } from 'three';
import { KERB, kerbPieces, type KerbPiece } from '../core/kerbs.ts';
import { ROAD, kerbGlow } from '../core/look.ts';
import { PALETTE } from '../core/palette.ts';
import { carPose } from '../state/carPose.ts';
import { LOOK_ON } from '../state/look.ts';
import { prefersReducedMotion } from '../state/motion.ts';

function place(mesh: InstancedMesh | null, pieces: readonly KerbPiece[]) {
  if (!mesh) return;
  const dummy = new Object3D();
  pieces.forEach((p, i) => {
    dummy.position.set(p.x, KERB.height / 2, p.z);
    dummy.rotation.set(0, p.heading, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    // The instance colours exist from the first frame, so lighting a block compiles nothing.
    if (LOOK_ON) mesh.setColorAt(i, WHITE);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

const WHITE = new Color(1, 1, 1);
const tint = new Color();

/**
 * Lights the blocks beside the moving car and lets the ones behind it fade (`kerbGlow`): each
 * block's colour is multiplied through its instance colour. `glow` holds how lit each one is.
 */
function answer(
  mesh: InstancedMesh | null,
  pieces: readonly KerbPiece[],
  glow: Float32Array,
  dt: number,
) {
  if (!mesh) return;
  let changed = false;
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i]!;
    const distance = Math.hypot(p.x - carPose.x, p.z - carPose.z);
    const level = kerbGlow(glow[i]!, distance, carPose.speed, dt);
    if (level === glow[i]) continue;
    glow[i] = level;
    mesh.setColorAt(i, tint.setScalar(1 + (ROAD.kerbs.gain - 1) * level));
    changed = true;
  }
  if (changed && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/**
 * The kerbs (`core/kerbs.ts`): red and white blocks end to end along the inside of every tight
 * corner, just outside the tarmac. One instanced mesh per colour, so two draw calls in all.
 * With the lit look the blocks beside the car brighten as it passes (not under reduced motion).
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
  const glow = useMemo(
    () => [new Float32Array(red.length), new Float32Array(white.length)] as const,
    [red, white],
  );
  useFrame((_, delta) => {
    if (!LOOK_ON || prefersReducedMotion()) return;
    answer(redMesh.current, red, glow[0], delta);
    answer(whiteMesh.current, white, glow[1], delta);
  });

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
