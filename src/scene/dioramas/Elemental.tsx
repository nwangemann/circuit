import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { GLOW, LIT, box, merge } from './build.ts';
import { Halo } from './Halo.tsx';
import { modelTime } from './time.ts';

const TILE = 0.2;
const PITCH = TILE + 0.03;
const ROW_Y = 0.36;
// Element tiles stand in a row facing the bay's open front, on a low plinth; the middle one is the active one.
const ROW = merge([
  box([5 * PITCH + 0.1, 0.08, 0.3], [0, 0.04, 0], 'carDark'),
  ...[-2, -1, 1, 2].flatMap((i) => [
    box([TILE, TILE, 0.04], [i * PITCH, ROW_Y, 0], 'skyLight'),
    box(
      [0.02, ROW_Y - TILE / 2 - 0.08, 0.02],
      [i * PITCH, (ROW_Y - TILE / 2 + 0.08) / 2, 0],
      'carDark',
    ),
  ]),
]);
const ACTIVE = merge([box([TILE, TILE, 0.04], [0, 0, 0], 'signWarm')]);

/** elemental: a row of element tiles, one raised and glowing, bobbing a little. */
export function Elemental() {
  const active = useRef<Group>(null);
  useFrame((state) => {
    if (active.current) {
      active.current.position.y = ROW_Y + 0.12 + 0.02 * Math.sin(modelTime(state) * 1.6);
    }
  });
  return (
    <group>
      <mesh geometry={ROW} material={LIT} />
      <group ref={active} position={[0, ROW_Y + 0.12, 0]}>
        <mesh geometry={ACTIVE} material={GLOW} />
        <Halo size={0.6} opacity={0.4} />
      </group>
    </group>
  );
}
