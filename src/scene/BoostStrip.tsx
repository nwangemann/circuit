import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, type BufferGeometry, type Mesh } from 'three';
import { BOOST_ATS, BOOST_STRIPS } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { poseAt } from '../core/track.ts';
import { clock, show as opening } from '../state/overture.ts';
import { arrowheads, fromTriangles } from './roadPaint.ts';

/** Three arrowheads along the strip, as z from its start, 0.02 m over the road. */
const HEADS = { width: 7, lead: 1.1, arm: 0.4, at: [0.2, 2.0, 3.8] } as const;
const ABOVE = 0.02;
const COLOUR = new Color(PALETTE.liveryAccent).multiplyScalar(0.8);

const flat = (): number => ABOVE;

/** Lit or out by size, so the material is compiled with the scene while it is still out. */
function light(mesh: Mesh | null, lit: boolean): void {
  mesh?.scale.setScalar(lit ? 1 : 1e-4);
}

/**
 * The boost strips' marks (docs/world.md, "Around the lap"): three lit arrowheads painted flat
 * on the road at each of `BOOST_STRIPS`, pointing the way of the lap. The boost itself is in
 * `core/car.ts` and `core/sim.ts`. In the opening show the paint is dark until the pulse round
 * the lap reaches it. With the lit look only. One draw call.
 */
export function BoostStrip() {
  const paint = useMemo(() => {
    const points: number[] = [];
    arrowheads(points, HEADS, flat);
    return fromTriangles(points);
  }, []);
  useEffect(() => () => paint.dispose(), [paint]);
  return (
    <>
      {BOOST_STRIPS.map((strip, i) => (
        <Mark key={strip.from} geometry={paint} from={strip.from} at={BOOST_ATS[i]!} />
      ))}
    </>
  );
}

/** One strip's paint, where `from` metres along the lap is, lit once the pulse has passed `at`. */
function Mark({ geometry, from, at }: { geometry: BufferGeometry; from: number; at: number }) {
  const pose = useMemo(() => poseAt(from, { x: 0, z: 0, heading: 0 }), [from]);
  const mesh = useRef<Mesh>(null);
  useFrame(() => light(mesh.current, !clock.playing || opening.pulse >= at));

  return (
    <mesh
      ref={mesh}
      geometry={geometry}
      position={[pose.x, 0, pose.z]}
      rotation={[0, pose.heading, 0]}
    >
      <meshBasicMaterial
        color={COLOUR}
        polygonOffset
        polygonOffsetFactor={-4}
        polygonOffsetUnits={-4}
      />
    </mesh>
  );
}
