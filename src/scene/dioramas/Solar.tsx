import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { GLOW, LIT, ball, merge, ring } from './build.ts';
import { modelTime } from './time.ts';

const ORBITS = [
  { radius: 0.35, size: 0.05, color: 'liveryAccent', period: 6 },
  { radius: 0.5, size: 0.07, color: 'kerbRed', period: 10 },
  { radius: 0.62, size: 0.06, color: 'grassLit', period: 16 },
] as const;
const SUN = merge([
  ball(0.2, [0, 0, 0], 'signWarm', undefined, 2),
  ...ORBITS.map((o) => ring(o.radius, 0.007, [0, 0, 0], 'textMuted')),
]);
const PLANETS = ORBITS.map((o) => merge([ball(o.size, [o.radius, 0, 0], o.color)]));

/** solar: a sun with three planets on their rings, each turning at its own pace. */
export function Solar() {
  const planets = useRef<(Group | null)[]>([]);
  useFrame((state) => {
    const t = modelTime(state);
    ORBITS.forEach((o, i) => {
      const g = planets.current[i];
      if (g) g.rotation.y = (2 * Math.PI * t) / o.period + i * 2.1;
    });
  });
  return (
    <group position={[0, 0.6, 0]} rotation={[0.35, 0, 0]}>
      <mesh geometry={SUN} material={GLOW} />
      {PLANETS.map((geometry, i) => (
        <group
          key={ORBITS[i]!.radius}
          ref={(g) => {
            planets.current[i] = g;
          }}
        >
          <mesh geometry={geometry} material={LIT} />
        </group>
      ))}
    </group>
  );
}
