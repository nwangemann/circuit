import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  type Group,
  type MeshBasicMaterial,
  Color,
} from 'three';
import { TOWER } from '../core/layout.ts';
import { ringPulse } from '../core/motion.ts';
import { PALETTE } from '../core/palette.ts';
import type { Route } from '../core/route.ts';
import { TOWER_PARTS as T, TOWER_ROOF_Y, aerialLit } from '../core/tower.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { show } from '../state/overture.ts';
import { opens } from './clickable.ts';
import { glowTexture } from './glowTexture.ts';
import { mergeParts } from './mergeParts.ts';
import { signAtlas } from './signTexture.ts';
import { lift } from './dim.ts';
import { useShow } from './useShow.ts';

const CONTACT: Route = { space: 'contact' };
const RING = new Color(PALETTE.accent);

/** Everything solid: base, shaft, cabin, roof, aerial, and the board with its posts. */
function towerGeometry() {
  const shaftY = T.base.height + T.shaft.height / 2;
  const b = T.board;
  return mergeParts([
    {
      geometry: new CylinderGeometry(T.base.radius, T.base.radius, T.base.height, 16),
      colour: PALETTE.floor,
      at: [0, T.base.height / 2, 0],
    },
    {
      geometry: new CylinderGeometry(T.shaft.radius, T.shaft.radius, T.shaft.height, T.shaft.sides),
      colour: PALETTE.garageWall,
      at: [0, shaftY, 0],
    },
    {
      geometry: new CylinderGeometry(T.cabin.top, T.cabin.bottom, T.cabin.height, T.cabin.sides),
      colour: PALETTE.carDark,
      at: [0, T.cabin.y, 0],
    },
    {
      geometry: new ConeGeometry(T.roof.radius, T.roof.height, T.cabin.sides),
      colour: PALETTE.carDark,
      at: [0, T.cabin.y + T.cabin.height / 2 + T.roof.height / 2, 0],
    },
    {
      geometry: new CylinderGeometry(T.aerial.radius, T.aerial.radius, T.aerial.height, 6),
      colour: PALETTE.carDark,
      at: [0, TOWER_ROOF_Y + T.aerial.height / 2 - 0.1, 0],
    },
    {
      geometry: new BoxGeometry(b.depth, b.height, b.width),
      colour: PALETTE.carDark,
      at: [b.east, b.y, 0],
    },
    ...[-1, 1].map((side) => ({
      geometry: new BoxGeometry(b.post, b.y, b.post),
      colour: PALETTE.carDark,
      at: [b.east - 0.02, b.y / 2, side * (b.width / 2 - 0.3)] as const,
    })),
  ]);
}

/** In the opening show the cabin's glass and the board come up with the ring. */
function lightCabin(glass: MeshBasicMaterial | null, face: MeshBasicMaterial | null): void {
  // The glass and the board are lit at most fully, while the ring may swell brighter.
  const on = Math.min(lift(show.ring), 1);
  if (glass) glass.opacity = T.glass.opacity * on;
  face?.color.setScalar(on);
}

/**
 * The control tower (docs/world.md, "The control tower"): a slim shaft with a glazed cabin, a
 * ring of light under the cabin that pulses slowly, an aerial whose lamp blinks every two seconds (steady under
 * reduced motion), and "Contact" on a board at its foot, facing the parked car. A click on it
 * opens Contact.
 */
export function Tower() {
  const lamp = useRef<Group>(null);
  const ring = useRef<MeshBasicMaterial>(null);
  const glass = useRef<MeshBasicMaterial>(null);
  const face = useRef<MeshBasicMaterial>(null);
  const solid = useMemo(() => towerGeometry(), []);
  const glow = glowTexture();
  const board = useMemo(
    () =>
      signAtlas(
        [
          {
            text: 'Contact',
            width: 480,
            height: 128,
            colour: PALETTE.text,
            background: PALETTE.carDark,
          },
        ],
        512,
      ),
    [],
  );
  useEffect(() => {
    // The one label's cell, as the texture's window (the atlas is larger than the label).
    const cell = board.uvs[0];
    if (!cell) return;
    board.texture.offset.set(cell.u0, cell.v0);
    board.texture.repeat.set(cell.u1 - cell.u0, cell.v1 - cell.v0);
  }, [board]);
  useEffect(
    () => () => {
      solid.dispose();
      board.texture.dispose();
    },
    [solid, board],
  );
  useFrame(({ clock }) => {
    const still = prefersReducedMotion();
    // The opening show switches the tower on: until then the lamp is out and the ring dark.
    if (lamp.current) {
      lamp.current.visible = show.ring > 0 && aerialLit(clock.elapsedTime, still);
    }
    // The ring of light breathes slowly.
    ring.current?.color
      .copy(RING)
      .multiplyScalar(ringPulse(clock.elapsedTime, still) * lift(show.ring));
  });
  useShow(() => lightCabin(glass.current, face.current));

  const b = T.board;
  return (
    <group position={[TOWER.x, 0, TOWER.z]}>
      <mesh geometry={solid} {...opens(CONTACT)}>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      <mesh position={[0, T.glass.y, 0]}>
        <cylinderGeometry
          args={[T.glass.top, T.glass.bottom, T.glass.height, T.cabin.sides, 1, true]}
        />
        <meshBasicMaterial
          ref={glass}
          color={PALETTE.glass}
          transparent
          opacity={T.glass.opacity}
          side={DoubleSide}
        />
      </mesh>
      <mesh position={[0, T.ring.y, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[T.ring.radius, T.ring.tube, 6, 32]} />
        <meshBasicMaterial ref={ring} color={PALETTE.accent} />
      </mesh>
      <group ref={lamp} position={[0, TOWER_ROOF_Y + T.aerial.height, 0]}>
        <mesh>
          <sphereGeometry args={[T.lamp.radius, 10, 8]} />
          <meshBasicMaterial color={PALETTE.brake} />
        </mesh>
        <points renderOrder={1}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[new Float32Array(3), 3]} />
          </bufferGeometry>
          <pointsMaterial
            map={glow}
            color={PALETTE.brake}
            size={T.lamp.halo}
            sizeAttenuation
            transparent
            opacity={0.8}
            blending={AdditiveBlending}
            depthWrite={false}
          />
        </points>
      </group>
      {/* The board's face: looks east, toward the parked car and the contact station. */}
      <mesh position={[b.east + b.depth / 2 + 0.01, b.y, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[b.width - 0.2, b.height - 0.2]} />
        <meshBasicMaterial ref={face} map={board.texture} />
      </mesh>
    </group>
  );
}
