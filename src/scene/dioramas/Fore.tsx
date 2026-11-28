import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { GLOW, LIT, ball, cyl, merge, prism } from './build.ts';
import { modelTime } from './time.ts';

// A small green with a flag, and a sun-and-cloud weather mark over it.
const GREEN = merge([
  ball(0.45, [0, 0, 0], 'grassLit', [1, 0.27, 1], 2),
  cyl(0.012, 0.012, 0.5, [0.1, 0.36, 0], 'kerbWhite', undefined, 6),
  prism(0.14, 0.2, 0.012, [0.11, 0.53, 0], 'liveryAccent', [0, 0, -Math.PI / 2]),
]);
const SUN = merge([cyl(0.1, 0.1, 0.02, [0, 0, 0], 'signWarm', [Math.PI / 2, 0, 0], 14)]);
const CLOUD = merge([
  ball(0.09, [0, 0, 0], 'kerbWhite'),
  ball(0.07, [0.1, -0.015, 0], 'kerbWhite'),
  ball(0.065, [-0.1, -0.02, 0], 'kerbWhite'),
]);

/** fore!: a green with a flag, under a sun and a drifting cloud. */
export function Fore() {
  const cloud = useRef<Group>(null);
  useFrame((state) => {
    if (cloud.current) cloud.current.position.x = -0.12 + 0.09 * Math.sin(modelTime(state) * 0.5);
  });
  return (
    <group>
      <mesh geometry={GREEN} material={LIT} />
      <mesh geometry={SUN} material={GLOW} position={[-0.2, 0.78, -0.05]} />
      <group ref={cloud} position={[-0.12, 0.7, 0.03]}>
        <mesh geometry={CLOUD} material={LIT} />
      </group>
    </group>
  );
}
