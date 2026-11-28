import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { GLOW, LIT, ball, cyl, merge, rod, type V3 } from './build.ts';
import { modelTime } from './time.ts';

// Seven stars in the shape of a dipper, on a dark disc tilted toward the viewer.
const STARS: readonly V3[] = [
  [-0.36, 0.02, 0.1],
  [-0.22, 0.02, 0.02],
  [-0.08, 0.02, 0.06],
  [0.05, 0.02, 0.0],
  [0.1, 0.02, -0.2],
  [0.3, 0.02, -0.22],
  [0.28, 0.02, -0.02],
];
const DISC = merge([cyl(0.5, 0.5, 0.02, [0, 0, 0], 'skyHigh', undefined, 20)]);
const LINES = merge([
  ...STARS.slice(1).map((p, i) => rod(STARS[i]!, p, 0.008, 'textMuted')),
  rod(STARS[6]!, STARS[3]!, 0.008, 'textMuted'),
]);
/** The stars twinkle in two sets, each star scaled about its own place. */
const SETS = [0, 1].map((set) => STARS.filter((_, i) => i % 2 === set));
const STAR = merge([ball(0.03, [0, 0, 0], 'star')]);

/** Stellar: a constellation, points joined by thin lines on a dark disc. */
export function Stellar() {
  const stars = useRef<(Group | null)[]>([]);
  useFrame((state) => {
    const t = modelTime(state);
    let n = 0;
    SETS.forEach((set, s) => {
      const size = 1 + 0.35 * Math.sin(t * 1.7 + s * Math.PI);
      for (let i = 0; i < set.length; i++) stars.current[n++]?.scale.setScalar(size);
    });
  });
  return (
    <group position={[0, 0.48, 0]} rotation={[Math.PI / 3, 0, 0]}>
      <mesh geometry={DISC} material={LIT} />
      <mesh geometry={LINES} material={GLOW} />
      {SETS.flat().map((at, i) => (
        <group
          key={at[0]}
          position={[...at]}
          ref={(g) => {
            stars.current[i] = g;
          }}
        >
          <mesh geometry={STAR} material={GLOW} />
        </group>
      ))}
    </group>
  );
}
