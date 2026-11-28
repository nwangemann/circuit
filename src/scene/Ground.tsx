import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry } from 'three';
import { PAVED } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { pavedMesh, ribbon, type FlatMesh } from '../core/ribbon.ts';
import { TRACK, TRACK_HALF_WIDTH } from '../core/track.ts';

/** The grass, 600 m square, centred on the origin. */
const GRASS_SIZE = 600;
/**
 * The flat layers sit a centimetre or two apart: paved shapes under the track ribbon, both over
 * the grass. Seen from far off that gap is finer than the depth buffer can tell apart, so each
 * layer is also pulled toward the camera in depth (`polygonOffset`), more for the higher one.
 */
const PAVED_Y = 0.015;
const TRACK_Y = 0.02;
const PAVED_OFFSET = -2;
const TRACK_OFFSET = -4;

function toGeometry(m: FlatMesh): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.positions, 3));
  const normals = new Float32Array(m.positions.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  g.setAttribute('normal', new BufferAttribute(normals, 3));
  g.setIndex(new BufferAttribute(m.indices, 1));
  g.computeBoundingSphere();
  return g;
}

function makeGround() {
  return {
    track: toGeometry(ribbon(TRACK, TRACK_HALF_WIDTH, TRACK_Y)),
    paved: toGeometry(pavedMesh(Object.values(PAVED), PAVED_Y)),
  };
}

/**
 * The ground: grass, the tarmac ribbon round the lap, and the paved shapes beside it (the apron,
 * the paddock pad, the tower pad and their links), in flat colours.
 */
export function Ground() {
  const geometry = useMemo(() => makeGround(), []);
  useEffect(
    () => () => {
      geometry.track.dispose();
      geometry.paved.dispose();
    },
    [geometry],
  );
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[GRASS_SIZE, GRASS_SIZE]} />
        <meshLambertMaterial color={PALETTE.grass} />
      </mesh>
      <mesh geometry={geometry.paved}>
        <meshLambertMaterial
          color={PALETTE.tarmac}
          polygonOffset
          polygonOffsetFactor={PAVED_OFFSET}
          polygonOffsetUnits={PAVED_OFFSET}
        />
      </mesh>
      <mesh geometry={geometry.track}>
        <meshLambertMaterial
          color={PALETTE.tarmac}
          polygonOffset
          polygonOffsetFactor={TRACK_OFFSET}
          polygonOffsetUnits={TRACK_OFFSET}
        />
      </mesh>
    </>
  );
}
