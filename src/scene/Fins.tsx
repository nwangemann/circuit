import { useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Color, type InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { FINS, finSpots } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';

const UNIT = new BoxGeometry(1, 1, 1);
const UP = new Vector3(0, 1, 0);
/** Each row's colour, the front row first, and how bright the blades are. */
const LEVEL = 0.4;
const COLOURS = [
  new Color(PALETTE.signCool).multiplyScalar(LEVEL),
  new Color(PALETTE.signWarm).multiplyScalar(LEVEL),
] as const;

/**
 * The fins (docs/world.md, "Around the lap"): two rows of tall thin lit blades outside the far
 * sweep, each row one colour, from `finSpots` in `core/layout.ts`. Seen from the road the back
 * row shows through the front one in bands, and the bands run along the rows only while the car
 * moves. With the lit look only. Not solid. Two draw calls, one instanced mesh a row.
 */
export function Fins() {
  const front = useRef<InstancedMesh>(null);
  const back = useRef<InstancedMesh>(null);
  const rows = useMemo(() => {
    const spots = finSpots();
    return [spots.filter((s) => s.row === 0), spots.filter((s) => s.row === 1)] as const;
  }, []);

  useLayoutEffect(() => {
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const at = new Vector3();
    const size = new Vector3();
    [front.current, back.current].forEach((mesh, row) => {
      if (!mesh) return;
      rows[row]!.forEach((spot, i) => {
        mesh.setMatrixAt(
          i,
          matrix.compose(
            at.set(spot.x, FINS.height / 2, spot.z),
            turn.setFromAxisAngle(UP, spot.facing),
            size.set(spot.width, FINS.height, FINS.thick),
          ),
        );
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }, [rows]);

  return (
    <>
      <instancedMesh ref={front} args={[UNIT, undefined, rows[0].length]}>
        <meshBasicMaterial color={COLOURS[0]} />
      </instancedMesh>
      <instancedMesh ref={back} args={[UNIT, undefined, rows[1].length]}>
        <meshBasicMaterial color={COLOURS[1]} />
      </instancedMesh>
    </>
  );
}
