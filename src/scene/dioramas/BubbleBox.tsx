import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { MeshLambertMaterial, type Group } from 'three';
import { PALETTE } from '../../core/palette.ts';
import { LIT, ball, box, merge, type Part } from './build.ts';
import { modelTime } from './time.ts';

const SIDE = 0.9;
const H = SIDE / 2;
const EDGE = 0.025;
// The twelve edges of a glass box.
const edges: Part[] = [];
for (const a of [-H, H]) {
  for (const b of [-H, H]) {
    edges.push(
      box([SIDE, EDGE, EDGE], [0, a, b], 'kerbWhite'),
      box([EDGE, SIDE, EDGE], [a, 0, b], 'kerbWhite'),
      box([EDGE, EDGE, SIDE], [a, b, 0], 'kerbWhite'),
    );
  }
}
const FRAME = merge(edges);
const BUBBLE = new MeshLambertMaterial({
  color: PALETTE.skyHorizon,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
});
/** Bubbles drift in two groups, so they do not all move as one. */
const GROUPS = [
  merge([
    ball(0.14, [-0.18, -0.12, 0.05], 'skyHorizon'),
    ball(0.09, [0.2, 0.1, -0.1], 'skyHorizon'),
    ball(0.07, [0.02, 0.24, 0.16], 'skyHorizon'),
  ]),
  merge([
    ball(0.11, [0.16, -0.2, 0.12], 'skyHorizon'),
    ball(0.08, [-0.22, 0.18, -0.14], 'skyHorizon'),
    ball(0.1, [-0.02, -0.02, -0.2], 'skyHorizon'),
  ]),
];

/** Bubble Box: a glass box with a few bubbles drifting inside. */
export function BubbleBox() {
  const groups = useRef<(Group | null)[]>([]);
  useFrame((state) => {
    const t = modelTime(state);
    groups.current.forEach((g, i) => {
      if (!g) return;
      g.position.y = 0.07 * Math.sin(t * 0.7 + i * 2.4);
      g.position.x = 0.05 * Math.sin(t * 0.45 + i * 1.3);
      g.rotation.y = 0.3 * Math.sin(t * 0.3 + i);
    });
  });
  return (
    <group position={[0, H + 0.03, 0]}>
      <mesh geometry={FRAME} material={LIT} />
      {GROUPS.map((geometry, i) => (
        <group
          key={i}
          ref={(g) => {
            groups.current[i] = g;
          }}
        >
          <mesh geometry={geometry} material={BUBBLE} />
        </group>
      ))}
    </group>
  );
}
