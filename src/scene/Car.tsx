import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type Group,
  type Material,
} from 'three';
import { CAR_LOOK, createCarLook, stepCarLook } from '../core/carLook.ts';
import { PALETTE } from '../core/palette.ts';
import { carPose } from '../state/carPose.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { monogramTexture } from './monogramTexture.ts';

/** After the `Driver` (−2) has written the pose, before the chase camera (−1). */
const CAR_PRIORITY = -1.5;

type V3 = [number, number, number];

/**
 * Departures from the parts table in the specs, found when the model was first looked at:
 * the side pods sit 0.15 further forward so they clear the rear tyres; a small gearbox block
 * carries the rear-wing pillar and the brake light, which otherwise float behind the tub; the
 * monogram is 0.32 square and lies on the slope of the nose instead of level above it.
 */
const POD_Z = -0.05;
const GEARBOX = { size: [0.36, 0.3, 0.66] as V3, at: [0, 0.45, -1.38] as V3 };
const MONOGRAM_PLATE = { side: 0.32, at: [0, 0.525, 1.33] as V3, slope: 0.186 };

const BRAKE_DIM = 0.4;

/** The brake light's brightness, set through a call so per-frame code mutates no hook value. */
function setBrake(material: MeshBasicMaterial, lit: boolean): void {
  material.opacity = lit ? 1 : BRAKE_DIM;
}

/** The wheels: where each sits, its size, and whether it steers. */
const WHEELS = [
  { x: 0.88, z: 1.05, r: CAR_LOOK.frontRadius, w: 0.4, front: true },
  { x: -0.88, z: 1.05, r: CAR_LOOK.frontRadius, w: 0.4, front: true },
  { x: 0.86, z: -1.05, r: CAR_LOOK.rearRadius, w: 0.52, front: false },
  { x: -0.86, z: -1.05, r: CAR_LOOK.rearRadius, w: 0.52, front: false },
] as const;
/** The hub disc, and a dark bar across it so the spin shows. */
const HUB = { r: 0.2, thickness: 0.02, bar: [0.02, 0.34, 0.07] as V3 };

/** The blob shadow: soft, dark and the car's footprint. */
const SHADOW = { r: 1.6, width: 1.9, length: 3.6, opacity: 0.35, y: 0.04, offset: -8 } as const;

const lambert = (color: string) => new MeshLambertMaterial({ color });

function makeMaterials() {
  return {
    livery: lambert(PALETTE.livery),
    accent: lambert(PALETTE.liveryAccent),
    dark: lambert(PALETTE.carDark),
    helmet: lambert(PALETTE.helmet),
    tyre: lambert(PALETTE.tyre),
    hub: lambert(PALETTE.kerbWhite),
    brake: new MeshBasicMaterial({
      color: PALETTE.brake,
      transparent: true,
      opacity: BRAKE_DIM,
    }),
    monogram: new MeshLambertMaterial({ map: monogramTexture() }),
  };
}

/** A soft round fall-off, for the shadow's alpha: dark in the middle, gone at the rim. */
function softDisc(): CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.55, '#ffffff');
  g.addColorStop(1, '#000000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new CanvasTexture(canvas);
}

function Box({ size, at, material }: { size: V3; at: V3; material: Material }) {
  return (
    <mesh position={at} material={material}>
      <boxGeometry args={size} />
    </mesh>
  );
}

/**
 * The car (docs/world.md, "The car"; sizes in the specs): a small, friendly open-wheel racer in
 * the livery colours, built from boxes, cones, spheres and cylinders. The `Driver` places this
 * group at the car's pose; inside, the body leans and bobs and the wheels steer and spin by
 * `core/carLook.ts`, read from `carPose` each frame. The wheels are outside the leaning body so
 * they stay on the ground. Under reduced motion the body holds still.
 */
export function Car() {
  const m = useMemo(() => makeMaterials(), []);
  const shadowAlpha = useMemo(() => softDisc(), []);
  useEffect(
    () => () => {
      for (const material of Object.values(m)) material.dispose();
      shadowAlpha.dispose();
    },
    [m, shadowAlpha],
  );
  const look = useMemo(() => createCarLook(), []);
  const body = useRef<Group>(null);
  const steers = useRef<(Group | null)[]>([]);
  const spins = useRef<(Group | null)[]>([]);

  useFrame(({ clock }, dt) => {
    stepCarLook(look, carPose, dt, clock.elapsedTime, prefersReducedMotion());
    body.current?.position.set(0, look.bob, 0);
    body.current?.rotation.set(look.pitch, 0, look.roll);
    WHEELS.forEach((w, i) => {
      steers.current[i]?.rotation.set(0, w.front ? look.wheelYaw : 0, 0);
      spins.current[i]?.rotation.set(w.front ? look.frontSpin : look.rearSpin, 0, 0);
    });
    setBrake(m.brake, look.brakeLit);
  }, CAR_PRIORITY);

  return (
    <group>
      <mesh
        position={[0, SHADOW.y, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[SHADOW.width / (2 * SHADOW.r), SHADOW.length / (2 * SHADOW.r), 1]}
        renderOrder={1}
      >
        <circleGeometry args={[SHADOW.r, 32]} />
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

      <group ref={body}>
        {/* Tub, its ends softened by a lower, longer box through it. */}
        <Box size={[0.9, 0.42, 2.1]} at={[0, 0.42, 0]} material={m.livery} />
        <Box size={[0.9, 0.3, 2.3]} at={[0, 0.42, 0]} material={m.livery} />
        {/* Nose: a cone pointing +Z, squashed in height, with a round tip. */}
        <mesh
          position={[0, 0.36, 1.55]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[1, 1, 0.6]}
          material={m.livery}
        >
          <coneGeometry args={[0.34, 1.1, 24]} />
        </mesh>
        <mesh position={[0, 0.36, 2.1]} material={m.accent}>
          <sphereGeometry args={[0.1, 12, 8]} />
        </mesh>
        <mesh
          position={MONOGRAM_PLATE.at}
          rotation={[-Math.PI / 2 + MONOGRAM_PLATE.slope, 0, 0]}
          material={m.monogram}
        >
          <planeGeometry args={[MONOGRAM_PLATE.side, MONOGRAM_PLATE.side]} />
        </mesh>
        {/* Side pods. */}
        <Box size={[0.5, 0.34, 1.1]} at={[0.62, 0.38, POD_Z]} material={m.accent} />
        <Box size={[0.5, 0.34, 1.1]} at={[-0.62, 0.38, POD_Z]} material={m.accent} />
        {/* Engine cover, tapering upward, and the air box behind the helmet. */}
        <Box size={[0.5, 0.5, 0.9]} at={[0, 0.75, -0.75]} material={m.livery} />
        <Box size={[0.3, 0.3, 0.9]} at={[0, 1.0, -0.75]} material={m.livery} />
        <Box size={[0.3, 0.22, 0.3]} at={[0, 1.08, -0.35]} material={m.dark} />
        {/* Driver: helmet, visor and the halo over them, open toward the back. */}
        <mesh position={[0, 0.92, 0.15]} material={m.helmet}>
          <sphereGeometry args={[0.3, 20, 14]} />
        </mesh>
        <Box size={[0.42, 0.12, 0.2]} at={[0, 0.95, 0.36]} material={m.dark} />
        <mesh position={[0, 0.86, 0.3]} rotation={[Math.PI / 2, 0, 0]} material={m.dark}>
          <torusGeometry args={[0.36, 0.035, 8, 16, Math.PI]} />
        </mesh>
        {/* Front wing and its end plates. */}
        <Box size={[1.9, 0.05, 0.42]} at={[0, 0.16, 1.85]} material={m.accent} />
        <Box size={[0.05, 0.2, 0.46]} at={[0.93, 0.2, 1.85]} material={m.livery} />
        <Box size={[0.05, 0.2, 0.46]} at={[-0.93, 0.2, 1.85]} material={m.livery} />
        {/* Gearbox, rear wing on its pillar, end plates, and the brake light. */}
        <Box size={GEARBOX.size} at={GEARBOX.at} material={m.dark} />
        <Box size={[1.5, 0.05, 0.34]} at={[0, 1.05, -1.45]} material={m.accent} />
        <Box size={[1.5, 0.05, 0.34]} at={[0, 1.22, -1.45]} material={m.accent} />
        <Box size={[0.05, 0.5, 0.42]} at={[0.75, 1.1, -1.45]} material={m.livery} />
        <Box size={[0.05, 0.5, 0.42]} at={[-0.75, 1.1, -1.45]} material={m.livery} />
        <Box size={[0.08, 0.5, 0.1]} at={[0, 0.8, -1.45]} material={m.livery} />
        <Box size={[0.16, 0.1, 0.04]} at={[0, 0.5, -1.72]} material={m.brake} />
      </group>

      {WHEELS.map((w, i) => (
        <group key={i} position={[w.x, w.r, w.z]}>
          <group ref={(g) => void (steers.current[i] = g)}>
            <group ref={(g) => void (spins.current[i] = g)}>
              <mesh rotation={[0, 0, Math.PI / 2]} material={m.tyre}>
                <cylinderGeometry args={[w.r, w.r, w.w, 20]} />
              </mesh>
              <mesh
                position={[Math.sign(w.x) * (w.w / 2 + HUB.thickness / 2), 0, 0]}
                rotation={[0, 0, Math.PI / 2]}
                material={m.hub}
              >
                <cylinderGeometry args={[HUB.r, HUB.r, HUB.thickness, 16]} />
              </mesh>
              <Box
                size={HUB.bar}
                at={[Math.sign(w.x) * (w.w / 2 + HUB.thickness + HUB.bar[0] / 2), 0, 0]}
                material={m.dark}
              />
            </group>
          </group>
        </group>
      ))}
    </group>
  );
}
