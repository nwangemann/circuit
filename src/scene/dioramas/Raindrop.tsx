import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { GLOW, LIT, ball, cone, merge, rod, type V3 } from './build.ts';
import { modelTime } from './time.ts';

const RADIUS = 0.4;
/** A point on the globe at a latitude and longitude in degrees, a hair above the surface. */
function onGlobe(lat: number, lon: number, lift = 0.008): V3 {
  const a = (lat * Math.PI) / 180;
  const o = (lon * Math.PI) / 180;
  const r = RADIUS + lift;
  return [r * Math.cos(a) * Math.sin(o), r * Math.sin(a), r * Math.cos(a) * Math.cos(o)];
}
// One river, from the high country down to the sea at the equator, winding as it goes.
const COURSE = Array.from({ length: 13 }, (_, i) => {
  const t = i / 12;
  return onGlobe(62 - 62 * t, 28 * t + 9 * Math.sin(t * 7));
});
const GLOBE = merge([ball(RADIUS, [0, 0, 0], 'skyHigh', undefined, 2)]);
const RIVER = merge(COURSE.slice(1).map((p, i) => rod(COURSE[i]!, p, 0.022, 'lampOn')));
const DROP = merge([
  ball(0.045, [0, 0, 0], 'lampOn'),
  cone(0.085, 0.11, [0, 0.015, 0], 'lampOn', 8),
]);
const SOURCE = COURSE[0]!;
const FALL = { from: 0.55, seconds: 4 } as const;

/** Raindrop: a globe with one bright river running to the sea, and a drop falling at its source. */
export function Raindrop() {
  const globe = useRef<Group>(null);
  const drop = useRef<Group>(null);
  useFrame((state) => {
    const t = modelTime(state);
    if (globe.current) globe.current.rotation.y = -0.35 + 0.35 * Math.sin(t * 0.25);
    if (drop.current) {
      // Falls for the first third of each cycle, then waits at the top, out of sight.
      const into = (t % FALL.seconds) / FALL.seconds;
      const fall = Math.min(1, into * 3);
      drop.current.position.y = SOURCE[1] + FALL.from * (1 - fall * fall);
      drop.current.visible = into < 1 / 3;
    }
  });
  return (
    <group position={[0, RADIUS + 0.08, 0]}>
      <group ref={globe}>
        <mesh geometry={GLOBE} material={LIT} />
        <mesh geometry={RIVER} material={GLOW} />
        <group ref={drop} position={[SOURCE[0], SOURCE[1] + FALL.from, SOURCE[2]]}>
          <mesh geometry={DROP} material={GLOW} />
        </group>
      </group>
    </group>
  );
}
