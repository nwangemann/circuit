import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AddOperation,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SphereGeometry,
  TorusGeometry,
  type Group,
  type Mesh,
} from 'three';
import { bonkShape, createBonkShape, type Bonk } from '../core/bonk.ts';
import { CAR_LOOK, createCarLook, stepCarLook } from '../core/carLook.ts';
import { LOOK } from '../core/look.ts';
import { rearBreath } from '../core/motion.ts';
import { PALETTE } from '../core/palette.ts';
import { visitorBonk } from '../state/bonk.ts';
import { CAR_LIT } from '../state/carLit.ts';
import { carPose, type CarPose } from '../state/carPose.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { environmentTexture } from './environmentTexture.ts';
import { glowTexture, shadowDiscTexture } from './glowTexture.ts';
import { box, mergeParts, type Part, type V3 } from './mergeParts.ts';
import { monogramTexture } from './monogramTexture.ts';

/** After the `Driver` (−2) has written the pose, before the chase camera (−1). */
const CAR_PRIORITY = -1.5;

/**
 * Departures from the parts table in the specs, found when the model was first looked at:
 * the side pods sit 0.15 further forward so they clear the rear tyres; a small gearbox block
 * carries the rear-wing pillar and the brake light, which otherwise float behind the tub; the
 * monogram is 0.32 square and lies on the slope of the nose instead of level above it.
 */
const POD_Z = -0.05;
const GEARBOX: { size: V3; at: V3 } = { size: [0.36, 0.3, 0.66], at: [0, 0.45, -1.38] };
const MONOGRAM_PLATE: { side: number; at: V3; slope: number } = {
  side: 0.32,
  at: [0, 0.525, 1.33],
  slope: 0.186,
};

const BRAKE_DIM = 0.4;

/** The paint: the body, the trim, and the helmet. */
export interface CarColours {
  body: string;
  accent: string;
  helmet: string;
}

const LIVERY: CarColours = {
  body: PALETTE.livery,
  accent: PALETTE.liveryAccent,
  helmet: PALETTE.helmet,
};

/** The brake light's brightness, set through a call so per-frame code mutates no hook value. */
function setBrake(material: MeshBasicMaterial, lit: boolean, rest: number): void {
  material.opacity = lit ? 1 : rest;
}

/** How much of the painted sky the body mirrors, in the lit look, added over its own colour. */
const GLOSS = 0.3;

/** The wheels: where each sits, its size, and whether it steers. */
const WHEELS = [
  { x: 0.88, z: 1.05, r: CAR_LOOK.frontRadius, w: 0.4, front: true },
  { x: -0.88, z: 1.05, r: CAR_LOOK.frontRadius, w: 0.4, front: true },
  { x: 0.86, z: -1.05, r: CAR_LOOK.rearRadius, w: 0.52, front: false },
  { x: -0.86, z: -1.05, r: CAR_LOOK.rearRadius, w: 0.52, front: false },
] as const;
/** The hub disc, and a dark bar across it so the spin shows. */
const HUB: { r: number; thickness: number; bar: V3 } = {
  r: 0.2,
  thickness: 0.02,
  bar: [0.02, 0.34, 0.07],
};

/** The blob shadow: soft, dark and the car's footprint. */
const SHADOW = {
  r: 1.6,
  width: 1.9,
  length: 3.6,
  opacity: 0.35,
  y: 0.04,
  offset: -8,
  shrink: 0.25,
} as const;

/** A part of the body that is a lamp: `STEADY` always shines, `BRAKE` follows the brake. */
const STEADY = 1;
const BRAKE = 2;
type BodyPart = Part & { glow?: number };
const lamp = (size: V3, at: V3, hex: string, glow: number): BodyPart => ({
  ...box(size, at, hex),
  glow,
});

/**
 * The car's lamps (`?car=lit`), as parts of the body: a bar the width of the rear wing under its
 * lower plane and the small light on the gearbox, which brighten under braking; a strip down the
 * back edge of each rear end plate in the trim colour.
 */
function lamps(accent: string): BodyPart[] {
  return [
    lamp([1.4, 0.05, 0.04], [0, 0.99, -1.63], PALETTE.brake, BRAKE),
    lamp([0.16, 0.1, 0.04], [0, 0.5, -1.72], PALETTE.brake, BRAKE),
    lamp([0.07, 0.5, 0.03], [0.75, 1.1, -1.675], accent, STEADY),
    lamp([0.07, 0.5, 0.03], [-0.75, 1.1, -1.675], accent, STEADY),
  ];
}

/**
 * The body's fixed parts, merged into one mesh (one draw call). The monogram (a texture) is a
 * separate mesh, and so is the brake light (which changes) unless the car is lit: then the lamps
 * are parts of the body, marked by a `glow` value on each vertex for the body's material.
 */
function bodyGeometry(colours: CarColours, lit: boolean): BufferGeometry {
  const { body: livery, accent, helmet } = colours;
  const dark = PALETTE.carDark;
  const parts: BodyPart[] = [
    // Tub, its ends softened by a lower, longer box through it.
    box([0.9, 0.42, 2.1], [0, 0.42, 0], livery),
    box([0.9, 0.3, 2.3], [0, 0.42, 0], livery),
    // Nose: a cone pointing +Z, squashed in height, with a round tip.
    {
      geometry: new ConeGeometry(0.34, 1.1, 24),
      colour: livery,
      at: [0, 0.36, 1.55],
      rotation: [Math.PI / 2, 0, 0],
      scale: [1, 1, 0.6],
    },
    { geometry: new SphereGeometry(0.1, 12, 8), colour: accent, at: [0, 0.36, 2.1] },
    // Side pods.
    box([0.5, 0.34, 1.1], [0.62, 0.38, POD_Z], accent),
    box([0.5, 0.34, 1.1], [-0.62, 0.38, POD_Z], accent),
    // Engine cover, tapering upward, and the air box behind the helmet.
    box([0.5, 0.5, 0.9], [0, 0.75, -0.75], livery),
    box([0.3, 0.3, 0.9], [0, 1.0, -0.75], livery),
    box([0.3, 0.22, 0.3], [0, 1.08, -0.35], dark),
    // Driver: helmet, visor and the halo over them, open toward the back.
    { geometry: new SphereGeometry(0.3, 20, 14), colour: helmet, at: [0, 0.92, 0.15] },
    box([0.42, 0.12, 0.2], [0, 0.95, 0.36], dark),
    {
      geometry: new TorusGeometry(0.36, 0.035, 8, 16, Math.PI),
      colour: dark,
      at: [0, 0.86, 0.3],
      rotation: [Math.PI / 2, 0, 0],
    },
    // Front wing and its end plates.
    box([1.9, 0.05, 0.42], [0, 0.16, 1.85], accent),
    box([0.05, 0.2, 0.46], [0.93, 0.2, 1.85], livery),
    box([0.05, 0.2, 0.46], [-0.93, 0.2, 1.85], livery),
    // Gearbox, rear wing on its pillar, and end plates.
    box(GEARBOX.size, GEARBOX.at, dark),
    box([1.5, 0.05, 0.34], [0, 1.05, -1.45], accent),
    box([1.5, 0.05, 0.34], [0, 1.22, -1.45], accent),
    box([0.05, 0.5, 0.42], [0.75, 1.1, -1.45], livery),
    box([0.05, 0.5, 0.42], [-0.75, 1.1, -1.45], livery),
    box([0.08, 0.5, 0.1], [0, 0.8, -1.45], livery),
    ...(lit ? lamps(accent) : []),
  ];
  // Merging unrolls each part's triangles, so a part's vertices are its index's length.
  const counts = parts.map((p) => (p.geometry.index ?? p.geometry.getAttribute('position')).count);
  const merged = mergeParts(parts);
  if (lit) {
    const glow = new Float32Array(merged.getAttribute('position').count);
    let from = 0;
    parts.forEach((p, i) => {
      glow.fill(p.glow ?? 0, from, from + counts[i]!);
      from += counts[i]!;
    });
    merged.setAttribute('glow', new BufferAttribute(glow, 1));
  }
  return merged;
}

/** How bright the lamps are, as a share of their colour: above 1, so the lit look blooms them. */
const LAMP = { steady: LOOK.boost, braking: LOOK.boost * 1.5 } as const;

interface LampLevels {
  uSteady: { value: number };
  uBrake: { value: number };
}

function setLamps(levels: LampLevels, braking: boolean, rest: number): void {
  levels.uBrake.value = braking ? LAMP.braking : LOOK.boost * rest;
}

/**
 * Makes the body's material draw its lamps: where a vertex carries `glow`, the pixel is the
 * part's own colour times the lamp's level, with no shading and no reflection.
 */
function lightLamps(material: MeshLambertMaterial, levels: LampLevels): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, levels);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float glow;\nvarying float vGlow;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vGlow;\nuniform float uSteady;\nuniform float uBrake;',
      )
      .replace(
        '#include <opaque_fragment>',
        'if (vGlow > 0.5) outgoingLight = vColor.rgb * (vGlow > 1.5 ? uBrake : uSteady);\n#include <opaque_fragment>',
      );
  };
  material.customProgramCacheKey = () => 'car-lit';
}

/**
 * The light the car throws on the road under it, in its own colour: faint, so the wet road's
 * mirror shows through it.
 */
const ROAD_GLOW = { halfWidth: 1.7, halfLength: 2.6, level: 0.12, y: 0.05, offset: -10 } as const;

/** The road light as one flat patch, facing up only, so the wet mirror skips it. */
function roadGlowGeometry(body: string): BufferGeometry {
  const { halfWidth: w, halfLength: l, level } = ROAD_GLOW;
  const tint = new Color(body).multiplyScalar(level);
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(
      new Float32Array([-w, 0, -l, -w, 0, l, w, 0, l, -w, 0, -l, w, 0, l, w, 0, -l]),
      3,
    ),
  );
  geometry.setAttribute(
    'uv',
    new BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0]), 2),
  );
  geometry.setAttribute(
    'color',
    new BufferAttribute(
      new Float32Array(Array.from({ length: 6 }, () => tint.toArray()).flat()),
      3,
    ),
  );
  return geometry;
}

/** One wheel, tyre, hub and hub bar merged, centred on its axle. */
function wheelGeometry(w: (typeof WHEELS)[number]): BufferGeometry {
  const side = Math.sign(w.x);
  const sideways: V3 = [0, 0, Math.PI / 2];
  return mergeParts([
    { geometry: new CylinderGeometry(w.r, w.r, w.w, 20), colour: PALETTE.tyre, rotation: sideways },
    {
      geometry: new CylinderGeometry(HUB.r, HUB.r, HUB.thickness, 16),
      colour: PALETTE.kerbWhite,
      at: [side * (w.w / 2 + HUB.thickness / 2), 0, 0],
      rotation: sideways,
    },
    box(HUB.bar, [side * (w.w / 2 + HUB.thickness + HUB.bar[0] / 2), 0, 0], PALETTE.carDark),
  ]);
}

function makeMaterials(lit: boolean) {
  const levels: LampLevels = { uSteady: { value: LAMP.steady }, uBrake: { value: 0 } };
  // The body: glossy, mirroring a small painted sky. The tyres stay matt.
  const body = new MeshLambertMaterial({
    vertexColors: true,
    envMap: environmentTexture(),
    combine: AddOperation,
    reflectivity: GLOSS,
  });
  if (lit) lightLamps(body, levels);
  return {
    levels,
    parts: new MeshLambertMaterial({ vertexColors: true }),
    body,
    // Additive and with a picture, so the lit look leaves its colour alone.
    roadGlow: new MeshBasicMaterial({
      map: glowTexture(),
      vertexColors: true,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: ROAD_GLOW.offset,
      polygonOffsetUnits: ROAD_GLOW.offset,
    }),
    brake: new MeshBasicMaterial({
      color: PALETTE.brake,
      transparent: true,
      opacity: BRAKE_DIM,
    }),
    monogram: new MeshLambertMaterial({ map: monogramTexture() }),
  };
}

/**
 * The car (docs/world.md, "The car"; sizes in the specs): a small, friendly open-wheel racer in
 * the livery colours, built from boxes, cones, spheres and cylinders. The `Driver` places this
 * group at the car's pose; inside, the body leans and bobs and the wheels steer and spin by
 * `core/carLook.ts`, read from `carPose` each frame. The wheels are outside the leaning body so
 * they stay on the ground. After a touch with the other car the whole car hops and the body
 * squashes, springs and wobbles by `bonk` (`core/bonk.ts`). Under reduced motion the body holds
 * still.
 */
export function Car({
  pose = carPose,
  colours = LIVERY,
  plate = true,
  bonk = visitorBonk,
}: {
  pose?: CarPose;
  colours?: CarColours;
  plate?: boolean;
  bonk?: Readonly<Bonk>;
}) {
  const m = useMemo(() => makeMaterials(CAR_LIT), []);
  const shadowAlpha = shadowDiscTexture();
  const bodyShape = useMemo(() => bodyGeometry(colours, CAR_LIT), [colours]);
  const roadGlowShape = useMemo(() => roadGlowGeometry(colours.body), [colours]);
  const wheelShapes = useMemo(() => WHEELS.map((w) => wheelGeometry(w)), []);
  useEffect(
    () => () => {
      for (const material of [m.parts, m.body, m.roadGlow, m.brake, m.monogram]) material.dispose();
      bodyShape.dispose();
      roadGlowShape.dispose();
      for (const g of wheelShapes) g.dispose();
    },
    [m, bodyShape, roadGlowShape, wheelShapes],
  );
  const look = useMemo(() => createCarLook(), []);
  const shape = useMemo(() => createBonkShape(), []);
  const body = useRef<Group>(null);
  const lift = useRef<Group>(null);
  const shadow = useRef<Mesh>(null);
  const roadGlow = useRef<Mesh>(null);
  const steers = useRef<(Group | null)[]>([]);
  const spins = useRef<(Group | null)[]>([]);

  useFrame(({ clock }, dt) => {
    const still = prefersReducedMotion();
    stepCarLook(look, pose, dt, clock.elapsedTime, still);
    bonkShape(bonk, shape, still);
    // The ramp, the jump and a bonk's hop: everything but the shadow rises and tips; the shadow
    // stays on the ground and draws in a little as the car leaves it.
    const air = pose.y - pose.ground + shape.hop;
    lift.current?.position.set(0, pose.y + shape.hop, 0);
    lift.current?.rotation.set(-Math.atan(pose.climb), shape.yaw, 0);
    shadow.current?.position.set(0, SHADOW.y + pose.ground, 0);
    roadGlow.current?.position.set(0, ROAD_GLOW.y + pose.ground, 0);
    const drawn = 1 / (1 + air * SHADOW.shrink);
    shadow.current?.scale.set(
      (SHADOW.width / (2 * SHADOW.r)) * drawn,
      (SHADOW.length / (2 * SHADOW.r)) * drawn,
      1,
    );
    body.current?.position.set(0, look.bob, 0);
    body.current?.rotation.set(look.pitch + shape.pitch, 0, look.roll + shape.roll);
    body.current?.scale.set(1 + shape.widen, 1 - pose.squash - shape.squash, 1 + shape.widen);
    WHEELS.forEach((w, i) => {
      steers.current[i]?.rotation.set(0, w.front ? look.wheelYaw : 0, 0);
      spins.current[i]?.rotation.set(w.front ? look.frontSpin : look.rearSpin, 0, 0);
    });
    const rest = rearBreath(clock.elapsedTime, prefersReducedMotion());
    setBrake(m.brake, look.brakeLit, rest);
    setLamps(m.levels, look.brakeLit, rest);
  }, CAR_PRIORITY);

  return (
    <group>
      <mesh
        ref={shadow}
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

      {CAR_LIT && (
        <mesh
          ref={roadGlow}
          position={[0, ROAD_GLOW.y, 0]}
          geometry={roadGlowShape}
          material={m.roadGlow}
          renderOrder={2}
        />
      )}

      <group ref={lift}>
        <group ref={body}>
          <mesh geometry={bodyShape} material={m.body} />
          {plate && (
            <mesh
              position={MONOGRAM_PLATE.at}
              rotation={[-Math.PI / 2 + MONOGRAM_PLATE.slope, 0, 0]}
              material={m.monogram}
            >
              <planeGeometry args={[MONOGRAM_PLATE.side, MONOGRAM_PLATE.side]} />
            </mesh>
          )}
          {!CAR_LIT && (
            <mesh position={[0, 0.5, -1.72]} material={m.brake}>
              <boxGeometry args={[0.16, 0.1, 0.04]} />
            </mesh>
          )}
        </group>

        {WHEELS.map((w, i) => (
          <group key={i} position={[w.x, w.r, w.z]}>
            <group ref={(g) => void (steers.current[i] = g)}>
              <group ref={(g) => void (spins.current[i] = g)}>
                <mesh geometry={wheelShapes[i]!} material={m.parts} />
              </group>
            </group>
          </group>
        ))}
      </group>
    </group>
  );
}
