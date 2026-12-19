import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry,
  Color,
  Float32BufferAttribute,
  type InstancedMesh,
  MeshBasicMaterial,
  Matrix4,
  Vector2,
  Vector3,
} from 'three';
import { FIELD } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { fieldSpots } from '../core/scatter.ts';
import { carPose } from '../state/carPose.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { nearestOther, otherPoses } from '../state/otherCars.ts';
import { QUALITY_OF } from '../state/tier.ts';
import { stepWorks, works } from '../state/works.ts';

/** How the field answers the car: a ring of light every `period` s, and a lean away from it. */
const MOVE = {
  /** Seconds for a ring to run from the car out to `reach`. */
  period: 4,
  reach: 60,
  /** Ring half-width, metres, and how much brighter a stalk is at the ring's crest. */
  width: 3,
  gain: 1.6,
  /** A stalk within `leanReach` metres of the car leans away from it, up to `lean` radians. */
  leanReach: 4,
  lean: (35 * Math.PI) / 180,
} as const;

/** The stalks' brightness: the top fifth full, the rest this share of it. */
const BASE = 0.5;
const LEVEL = 0.35;

const COLOUR_PARS = /* glsl */ `
uniform vec2 uCar;
uniform vec2 uCar2;
uniform float uTime;
uniform float uMotion;
uniform float uAwake;
`;

// After the colour attribute is read: where the stalk's foot is, and the travelling ring's lift.
const COLOUR_VERTEX = /* glsl */ `
vec4 fieldFoot = instanceMatrix * vec4(0.0, -0.5, 0.0, 1.0);
float fieldDist1 = length(fieldFoot.xz - uCar);
float fieldDist2 = length(fieldFoot.xz - uCar2);
float fieldDist = min(fieldDist1, fieldDist2);
float fieldRing = fract(uTime / ${MOVE.period.toFixed(1)}) * ${MOVE.reach.toFixed(1)};
float fieldBand = (fieldDist - fieldRing) / ${MOVE.width.toFixed(1)};
vColor.rgb *= uAwake * (1.0 + uMotion * ${MOVE.gain.toFixed(2)} * exp(-fieldBand * fieldBand)
  * (1.0 - fieldRing / ${MOVE.reach.toFixed(1)}));
`;

// The same as three's project_vertex, with the stalk bent about its foot, away from the car.
const PROJECT_VERTEX = /* glsl */ `
vec4 fieldWorld = instanceMatrix * vec4(transformed, 1.0);
float fieldUp = fieldWorld.y - fieldFoot.y;
vec2 fieldAway = fieldFoot.xz - (fieldDist1 <= fieldDist2 ? uCar : uCar2);
float fieldPush = (1.0 - smoothstep(0.0, ${MOVE.leanReach.toFixed(1)}, fieldDist)) * uMotion;
float fieldAngle = fieldPush * ${MOVE.lean.toFixed(4)};
fieldWorld.xz += normalize(fieldAway + vec2(1e-4)) * sin(fieldAngle) * fieldUp;
fieldWorld.y -= fieldUp * (1.0 - cos(fieldAngle));
vec4 mvPosition = modelViewMatrix * fieldWorld;
gl_Position = projectionMatrix * mvPosition;
`;

/** The unit stalk: a box with the top fifth in full colour (the vertex colour). */
function stalkGeometry(): BoxGeometry {
  const geometry = new BoxGeometry(1, 1, 1, 1, 5, 1);
  const position = geometry.getAttribute('position');
  const colours: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const level = position.getY(i) >= 0.3 - 1e-6 ? 1 : BASE;
    colours.push(level, level, level);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}

function stalkMaterial(
  motion: { value: number },
  time: { value: number },
  awake: { value: number },
  car: Vector2,
  car2: Vector2,
) {
  const material = new MeshBasicMaterial({
    color: new Color(PALETTE.signCool).multiplyScalar(LEVEL),
    vertexColors: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCar = { value: car };
    shader.uniforms.uCar2 = { value: car2 };
    shader.uniforms.uTime = time;
    shader.uniforms.uMotion = motion;
    shader.uniforms.uAwake = awake;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${COLOUR_PARS}`)
      .replace('#include <color_vertex>', `#include <color_vertex>${COLOUR_VERTEX}`)
      .replace('#include <project_vertex>', PROJECT_VERTEX);
  };
  material.customProgramCacheKey = () => 'field';
  return material;
}

interface Uniforms {
  car: Vector2;
  car2: Vector2;
  time: { value: number };
  motion: { value: number };
  awake: { value: number };
}

/** Sets the shader's uniforms for this frame: the car's place, the time, and whether it may move. */
function follow(u: Uniforms, time: number): void {
  u.car.set(carPose.x, carPose.z);
  // Of the AI cars, the one nearest the visitor's car leans the stalks too.
  const near = nearestOther(carPose.x, carPose.z);
  if (near >= 0) u.car2.set(otherPoses[near]!.x, otherPoses[near]!.z);
  else u.car2.set(1e5, 1e5);
  u.time.value = time;
  u.motion.value = prefersReducedMotion() ? 0 : 1;
  u.awake.value = works.field;
}

/**
 * The field (docs/world.md, "Around the lap"): a few hundred thin lit stalks standing in the
 * infield, from `fieldSpots` in `core/scatter.ts`, as many as the tier allows. A ring of light
 * runs out from the car every few seconds and stalks near the car lean away from it, both done
 * in the vertex shader from the car's place and the time; neither under reduced motion. One
 * instanced mesh, one draw call. Not solid.
 */
export function Field() {
  const mesh = useRef<InstancedMesh>(null);
  const spots = useMemo(() => fieldSpots(QUALITY_OF.stalks), []);
  const geometry = useMemo(() => stalkGeometry(), []);
  const uniforms = useMemo(
    () => ({
      car: new Vector2(),
      car2: new Vector2(1e5, 1e5),
      time: { value: 0 },
      motion: { value: 1 },
      awake: { value: 1 },
    }),
    [],
  );
  const material = useMemo(
    () =>
      stalkMaterial(uniforms.motion, uniforms.time, uniforms.awake, uniforms.car, uniforms.car2),
    [uniforms],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const matrix = new Matrix4();
    const at = new Vector3();
    spots.forEach((s, i) => {
      matrix.makeScale(FIELD.thick, s.height, FIELD.thick);
      matrix.setPosition(at.set(s.x, s.height / 2, s.z));
      m.setMatrixAt(i, matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [spots]);

  useFrame((state) => {
    stepWorks(state.clock.elapsedTime);
    follow(uniforms, state.clock.elapsedTime);
  });

  return (
    <instancedMesh ref={mesh} args={[geometry, material, spots.length]} frustumCulled={false} />
  );
}
