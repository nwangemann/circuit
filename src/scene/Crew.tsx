import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry,
  CylinderGeometry,
  type Group,
  type Mesh,
  MeshLambertMaterial,
  SphereGeometry,
} from 'three';
import { createCrew, stepCrew } from '../core/crew.ts';
import { worldToGarage } from '../core/garage.ts';
import { PALETTE, type PaletteKey } from '../core/palette.ts';
import { carPose } from '../state/carPose.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { shadowDiscTexture } from './glowTexture.ts';
import { mergeParts, type Part, type V3 } from './mergeParts.ts';

/** Each member's helmet, and its tool (a spanner, a wheel gun, a tablet), in route order. */
const HELMETS: readonly PaletteKey[] = ['livery', 'liveryAccent', 'helmet'];

/** The blob shadow under a figure, as the car's. */
const SHADOW = { r: 0.4, opacity: 0.3, y: 0.04, offset: -8 } as const;

const part = (
  geometry: Part['geometry'],
  colour: PaletteKey,
  at: V3,
  rotation?: V3,
  scale?: V3,
): Part => ({
  geometry,
  colour: PALETTE[colour],
  at,
  ...(rotation ? { rotation } : {}),
  ...(scale ? { scale } : {}),
});

const slab = (size: V3, colour: PaletteKey, at: V3, rotation?: V3): Part =>
  part(new BoxGeometry(...size), colour, at, rotation);

/** The tool in a member's hand. */
function toolParts(member: number): Part[] {
  if (member === 0) {
    return [
      slab([0.05, 0.05, 0.34], 'kerbWhite', [0.3, 0.42, 0.28]),
      slab([0.12, 0.05, 0.08], 'kerbWhite', [0.3, 0.42, 0.46]),
    ];
  }
  if (member === 1) return [slab([0.1, 0.14, 0.26], 'liveryAccent', [0.3, 0.42, 0.26])];
  return [slab([0.24, 0.3, 0.03], 'glass', [0, 0.5, 0.3], [-0.4, 0, 0])];
}

/** One figure, origin on the floor between the feet, facing +z. */
function figureGeometry(member: number) {
  return mergeParts([
    part(new CylinderGeometry(0.22, 0.26, 0.5), 'garageWall', [0, 0.37, 0]),
    part(new SphereGeometry(0.24), 'garageWall', [0, 0.62, 0], undefined, [1, 0.7, 1]),
    part(new SphereGeometry(0.2, 16, 12), HELMETS[member]!, [0, 0.85, 0]),
    slab([0.26, 0.09, 0.1], 'carDark', [0, 0.87, 0.16]),
    slab([0.14, 0.1, 0.22], 'carDark', [-0.11, 0.05, 0.04]),
    slab([0.14, 0.1, 0.22], 'carDark', [0.11, 0.05, 0.04]),
    slab([0.08, 0.26, 0.08], 'carDark', [-0.3, 0.5, 0.06], [-0.5, 0, 0]),
    slab([0.08, 0.26, 0.08], 'carDark', [0.3, 0.5, 0.06], [-0.5, 0, 0]),
    ...toolParts(member),
  ]);
}

const none = () => null;

/**
 * The garage crew (docs/world.md, "The garage"): three small figures that work round the car in
 * its box and stand at the walls when it is away. Their motion is `core/crew.ts`; this only
 * draws it, in the garage's own frame, so it is mounted inside the garage's group. Not solid:
 * no click lands on a figure.
 */
export function Crew() {
  const crew = useMemo(() => createCrew(), []);
  const shapes = useMemo(() => [0, 1, 2].map(figureGeometry), []);
  const material = useMemo(() => new MeshLambertMaterial({ vertexColors: true }), []);
  const shadowAlpha = shadowDiscTexture();
  const bodies = useRef<(Group | null)[]>([]);
  const lifts = useRef<(Group | null)[]>([]);
  const shadows = useRef<(Mesh | null)[]>([]);
  useEffect(
    () => () => {
      shapes.forEach((g) => g.dispose());
      material.dispose();
    },
    [shapes, material],
  );

  useFrame((_, dt) => {
    const [x, z] = worldToGarage(carPose.x, carPose.z);
    stepCrew(
      crew,
      { x, z, heading: carPose.heading, speed: carPose.speed },
      Math.min(dt, 0.1),
      prefersReducedMotion(),
    );
    crew.members.forEach((m, i) => {
      bodies.current[i]?.position.set(m.x, 0, m.z);
      bodies.current[i]?.rotation.set(0, m.heading, 0);
      const lift = lifts.current[i];
      if (lift) {
        lift.position.set(0, m.y, 0);
        lift.rotation.set(m.lean, m.twist, 0);
        lift.scale.set(1 + m.squash / 2, 1 - m.squash, 1 + m.squash / 2);
      }
      const shadow = shadows.current[i];
      if (shadow) {
        shadow.position.set(m.x, SHADOW.y, m.z);
        shadow.scale.setScalar(1 / (1 + m.y * 2));
      }
    });
  });

  return (
    <group>
      {shapes.map((shape, i) => (
        <group
          key={i}
          ref={(g) => {
            bodies.current[i] = g;
          }}
          position={[crew.members[i]!.x, 0, crew.members[i]!.z]}
        >
          <group
            ref={(g) => {
              lifts.current[i] = g;
            }}
          >
            <mesh geometry={shape} material={material} raycast={none} />
          </group>
        </group>
      ))}
      {shapes.map((_, i) => (
        <mesh
          key={`shadow${i}`}
          ref={(g) => {
            shadows.current[i] = g;
          }}
          position={[crew.members[i]!.x, SHADOW.y, crew.members[i]!.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={1}
          raycast={none}
        >
          <circleGeometry args={[SHADOW.r, 24]} />
          <meshBasicMaterial
            color="#000000"
            transparent
            opacity={SHADOW.opacity}
            alphaMap={shadowAlpha}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={SHADOW.offset}
            polygonOffsetUnits={SHADOW.offset}
          />
        </mesh>
      ))}
    </group>
  );
}
