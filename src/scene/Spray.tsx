import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  type ShaderMaterial,
} from 'three';
import { PALETTE } from '../core/palette.ts';
import { RAIN } from '../core/rain.ts';
import { carPose, type CarPose } from '../state/carPose.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { OTHERS_MAX, otherBodies, otherPoses } from '../state/otherCars.ts';
import { glowTexture } from './glowTexture.ts';

const SPRAY = RAIN.spray;
const CARS = OTHERS_MAX + 1;
const POOL = SPRAY.perCar * CARS;
/** Metres either side of the centre line, and behind the centre, where the rear wheels are. */
const WHEEL_SIDE = 0.75;
const WHEEL_BEHIND = 1.1;
/** The top speed the spray rate scales to, m/s. */
const TOP = 34;
const SPRAY_PRIORITY = -1.4;
const NEVER = -1e6;

// Each particle moves from the clock: origin + velocity × age, rising and growing with age.
const VERTEX = /* glsl */ `
attribute vec3 aOrigin;
attribute vec3 aVelocity;
attribute float aBirth;
uniform float uTime;
uniform float uLife;
uniform float uRise;
uniform float uSize;
uniform float uMaxPixels;
uniform float uViewHeight;
uniform float uPixelRatio;
varying float vFade;

void main() {
  float t = (uTime - aBirth) / uLife;
  if (t < 0.0 || t >= 1.0) {
    vFade = 0.0;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  float age = t * uLife;
  vec3 p = aOrigin + aVelocity * age;
  p.y += uRise * t;
  float size = uSize * (0.4 + 0.6 * t);
  vFade = 1.0 - t;
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  float pixels = size * projectionMatrix[1][1] * uViewHeight * 0.5 / max(-view.z, 0.01);
  gl_Position = projectionMatrix * view;
  gl_PointSize = min(pixels, uMaxPixels) * uPixelRatio;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColour;
uniform float uStrength;
uniform sampler2D uMap;
varying float vFade;

void main() {
  float a = texture2D(uMap, gl_PointCoord).a;
  float alpha = a * vFade * uStrength;
  if (alpha <= 0.001) discard;
  gl_FragColor = vec4(uColour * alpha, alpha);
  #include <colorspace_fragment>
}
`;

interface Pool {
  geometry: BufferGeometry;
  origin: BufferAttribute;
  velocity: BufferAttribute;
  birth: BufferAttribute;
  /** Next slot in each car's ring, which wheel is next, and the particles owed. */
  next: number[];
  side: number[];
  owed: number[];
}

function createPool(): Pool {
  const geometry = new BufferGeometry();
  const origin = new BufferAttribute(new Float32Array(POOL * 3), 3).setUsage(DynamicDrawUsage);
  const velocity = new BufferAttribute(new Float32Array(POOL * 3), 3).setUsage(DynamicDrawUsage);
  const birth = new BufferAttribute(new Float32Array(POOL).fill(NEVER), 1).setUsage(
    DynamicDrawUsage,
  );
  // `position` is the buffer's vertex count; the shader reads the origin instead.
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(POOL * 3), 3));
  geometry.setAttribute('aOrigin', origin);
  geometry.setAttribute('aVelocity', velocity);
  geometry.setAttribute('aBirth', birth);
  return {
    geometry,
    origin,
    velocity,
    birth,
    next: Array.from({ length: CARS }, () => 0),
    side: Array.from({ length: CARS }, () => 1),
    owed: Array.from({ length: CARS }, () => 0),
  };
}

/** Starts one particle at a rear wheel of a car: it drifts back at 10% to 50% of the car's speed, a little to one side. */
function emit(pool: Pool, car: number, pose: Readonly<CarPose>, time: number): void {
  const slot = car * SPRAY.perCar + (pool.next[car]! % SPRAY.perCar);
  pool.next[car] = (pool.next[car]! + 1) % SPRAY.perCar;
  const side = pool.side[car]!;
  pool.side[car] = -side;
  const sin = Math.sin(pose.heading);
  const cos = Math.cos(pose.heading);
  // Along the heading is (sin, cos); the car's left is (cos, −sin).
  const o = WHEEL_SIDE * side;
  const x = pose.x - sin * WHEEL_BEHIND + cos * o;
  const z = pose.z - cos * WHEEL_BEHIND - sin * o;
  const drift = (Math.random() * 2 - 1) * 1.2;
  const back = -(0.1 + 0.4 * Math.random()) * pose.speed;
  pool.origin.setXYZ(slot, x, 0.1, z);
  pool.velocity.setXYZ(slot, back * sin + drift * cos, 0, back * cos - drift * sin);
  pool.birth.setX(slot, time);
}

function upload(pool: Pool): void {
  pool.origin.needsUpdate = true;
  pool.velocity.needsUpdate = true;
  pool.birth.needsUpdate = true;
}

function stepCar(
  pool: Pool,
  car: number,
  pose: Readonly<CarPose>,
  ok: boolean,
  time: number,
  dt: number,
): void {
  const speed = Math.abs(pose.speed);
  if (!ok || speed <= SPRAY.fromSpeed) {
    pool.owed[car] = 0;
    return;
  }
  const share = Math.min(speed / TOP, 1);
  pool.owed[car] = pool.owed[car]! + (SPRAY.perCar / SPRAY.life) * (0.5 + 0.5 * share) * dt;
  while (pool.owed[car]! >= 1) {
    pool.owed[car] = pool.owed[car]! - 1;
    emit(pool, car, pose, time);
  }
}

/**
 * Spray off the wet road behind each car going fast on tarmac (`RAIN.spray`): one `Points`, a
 * pool of `perCar` particles for the visitor's car and each AI car. Each particle is started
 * with its birth time and moves in the vertex shader from the clock. Not mounted under
 * reduced motion. For an AI car only its speed is known, so it sprays whenever it is fast.
 */
export function Spray() {
  const pool = useMemo(() => createPool(), []);
  const shader = useRef<ShaderMaterial>(null);
  const look = useMemo(
    () => ({
      uniforms: {
        uColour: { value: new Color(PALETTE.kerbWhite) },
        uStrength: { value: SPRAY.strength },
        uMap: { value: glowTexture() },
        uTime: { value: 0 },
        uLife: { value: SPRAY.life },
        uRise: { value: SPRAY.rise },
        uSize: { value: SPRAY.size },
        uMaxPixels: { value: SPRAY.maxPixels },
        uViewHeight: { value: 1 },
        uPixelRatio: { value: 1 },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      fog: false,
      toneMapped: false,
    }),
    [],
  );
  useEffect(() => () => pool.geometry.dispose(), [pool]);

  useFrame(({ gl, size, clock }, delta) => {
    const time = clock.elapsedTime;
    const dt = Math.min(delta, 0.1);
    stepCar(pool, 0, carPose, carPose.surface === 'tarmac' && !carPose.airborne, time, dt);
    for (let i = 0; i < OTHERS_MAX; i++) {
      stepCar(pool, i + 1, otherPoses[i]!, otherBodies[i]!.on, time, dt);
    }
    upload(pool);
    const u = shader.current?.uniforms;
    if (u) {
      u.uTime!.value = time;
      u.uViewHeight!.value = size.height;
      u.uPixelRatio!.value = gl.getPixelRatio();
    }
  }, SPRAY_PRIORITY);

  return (
    <points geometry={pool.geometry} frustumCulled={false} renderOrder={2}>
      <shaderMaterial ref={shader} args={[look]} />
    </points>
  );
}

/** The mount: nothing under reduced motion. */
export function SprayMount() {
  return prefersReducedMotion() ? null : <Spray />;
}
