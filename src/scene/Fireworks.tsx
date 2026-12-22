import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';
import { FIREWORKS, buildVolley, sparksFor, type Volley } from '../core/fireworks.ts';
import { OVERTURE } from '../core/overture.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { first } from '../state/night.ts';
import { show } from '../state/overture.ts';
import { QUALITY_OF } from '../state/tier.ts';
import { glowTexture } from './glowTexture.ts';

/**
 * Each spark's place at the moment, worked out here with the same formulas as `sparkAt` in
 * `core/fireworks.ts`. `position` is where its shell bursts, `aDir` the spark's velocity at the
 * burst, `aInfo` the burst's time, the trail point's delay, its weight and its size, and
 * `aRocket` marks the spark that climbs before the burst.
 */
const VERTEX = /* glsl */ `
attribute vec3 aDir;
attribute vec4 aInfo;
attribute float aRocket;
attribute vec3 aColor;
// the show's time in seconds
uniform float uTime;
// rise, life, attack, launch height
uniform vec4 uBurst;
// drag, gravity, a rising shell's brightness
uniform vec3 uFall;
// size in meters, largest size in pixels, half the picture's height in pixels
uniform vec3 uPoint;
varying float vLevel;
varying vec3 vColor;

void main() {
  float age = uTime - aInfo.y;
  float tau = age - aInfo.x;
  vec3 p = position;
  float level = 0.0;
  if (tau < 0.0) {
    float rho = (age - (aInfo.x - uBurst.x)) / uBurst.x;
    if (aRocket > 0.5 && rho >= 0.0) {
      p.y = mix(uBurst.w, position.y, 1.0 - (1.0 - rho) * (1.0 - rho));
      level = uFall.z * aInfo.z;
    }
  } else if (tau <= uBurst.y) {
    float reach = (1.0 - exp(-uFall.x * tau)) / uFall.x;
    p += aDir * reach;
    p.y -= 0.5 * uFall.y * tau * tau;
    float left = 1.0 - tau / uBurst.y;
    level = min(1.0, tau / uBurst.z) * left * left * aInfo.z;
  }
  vLevel = level;
  vColor = aColor;
  vec4 view = viewMatrix * modelMatrix * vec4(p, 1.0);
  gl_PointSize = level > 0.0 ? min(uPoint.y, uPoint.x * aInfo.w * uPoint.z / -view.z) : 0.0;
  gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
varying float vLevel;
varying vec3 vColor;
void main() {
  float glow = texture2D(uMap, gl_PointCoord).r;
  gl_FragColor = vec4(vColor * glow * vLevel, 1.0);
  #include <colorspace_fragment>
}`;

const buffer = new Vector2();

/** The volley's points: for each shell, each spark, each trail point, in that order. */
function volleyGeometry(v: Volley, only = -1): BufferGeometry {
  const { shells, trail, bursts } = FIREWORKS;
  const total = only < 0 ? v.points : v.sparks * trail.points;
  const centre = new Float32Array(total * 3);
  const dir = new Float32Array(total * 3);
  const info = new Float32Array(total * 4);
  const rocket = new Float32Array(total);
  const colour = new Float32Array(total * 3);
  const tint = new Color();
  let n = 0;
  for (let s = 0; s < shells; s++) {
    if (only >= 0 && s !== only) continue;
    tint.set(FIREWORKS.colours[s]!).multiplyScalar(FIREWORKS.look.strength);
    for (let j = 0; j < v.sparks; j++) {
      for (let k = 0; k < trail.points; k++, n++) {
        centre.set([v.centre[s * 3]!, v.centre[s * 3 + 1]!, v.centre[s * 3 + 2]!], n * 3);
        const i = (s * v.sparks + j) * 3;
        dir.set([v.velocity[i]!, v.velocity[i + 1]!, v.velocity[i + 2]!], n * 3);
        info.set([bursts[s]!, k * trail.gap, trail.weight[k]!, trail.scale[k]!], n * 4);
        rocket[n] = j === 0 ? 1 : 0;
        colour.set([tint.r, tint.g, tint.b], n * 3);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(centre, 3));
  geometry.setAttribute('aDir', new BufferAttribute(dir, 3));
  geometry.setAttribute('aInfo', new BufferAttribute(info, 4));
  geometry.setAttribute('aRocket', new BufferAttribute(rocket, 1));
  geometry.setAttribute('aColor', new BufferAttribute(colour, 3));
  return geometry;
}

function makeFireworks(only = -1): Points {
  const { burst, rise, launch, rocket, look } = FIREWORKS;
  const material = new ShaderMaterial({
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uBurst: { value: new Vector4(rise, burst.life, burst.attack, launch) },
      uFall: { value: new Vector3(burst.drag, burst.gravity, rocket) },
      uPoint: { value: new Vector3(look.size, look.maxPixels, 360) },
      uMap: { value: glowTexture() },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
  });
  const points = new Points(
    volleyGeometry(buildVolley(sparksFor(QUALITY_OF.sparks)), only),
    material,
  );
  // Drawn at once, dark, so the scene's compile finds it; the vertex shader moves every point.
  points.frustumCulled = false;
  points.renderOrder = 1;
  return points;
}

/** Writes the show's time and the picture's size to the shader. */
function lightVolley(points: Points, gl: WebGLRenderer): void {
  const u = (points.material as ShaderMaterial).uniforms;
  const { from, to } = OVERTURE.volley;
  u.uTime!.value = from + show.volley * (to - from);
  (u.uPoint!.value as Vector3).z = gl.getDrawingBufferSize(buffer).y / 2;
}

/** Writes the single shell's time (seconds since it was launched) and the picture's size. */
function lightShell(points: Points, gl: WebGLRenderer, age: number): void {
  const u = (points.material as ShaderMaterial).uniforms;
  u.uTime!.value = FIREWORKS.bursts[FIRST_SHELL]! - FIREWORKS.rise - 0.1 + age;
  (u.uPoint!.value as Vector3).z = gl.getDrawingBufferSize(buffer).y / 2;
}

function disposeFireworks(points: Points): void {
  points.geometry.dispose();
  (points.material as ShaderMaterial).dispose();
}

/**
 * The opening show's volley: one `Points` mesh, one draw call, `QUALITY_OF.sparks` points in all
 * (`core/fireworks.ts`). Every spark moves in the vertex shader from the show's time; here only
 * two uniforms are written each frame, from the show's own frame loop, since the sparks run on
 * after the show proper is done. `Overture` mounts it for the show and unmounts it when the
 * volley ends, which frees the mesh.
 */
export function Fireworks() {
  const gl = useThree((s) => s.gl);
  const points = useMemo(() => makeFireworks(), []);
  useEffect(() => () => disposeFireworks(points), [points]);
  useFrame(() => lightVolley(points, gl));
  return <primitive object={points} />;
}

/** Seconds the single shell of first light stays mounted. */
const FIRST_LIGHT_SECONDS = 3.5;
/** Which of the volley's shells is fired, and how long before its burst it is launched. */
const FIRST_SHELL = 2;

/**
 * First light's one shell over the name: the volley's middle shell on its own clock, mounted
 * when first light begins (`first` in `state/night.ts`) and gone after 3.5 s. None under reduced
 * motion.
 */
export function FirstLight() {
  const [started, setStarted] = useState(false);
  const [done, setDone] = useState(false);
  const live = useRef(0);
  useFrame((_, dt) => {
    if (done || prefersReducedMotion()) return;
    if (!started) {
      if (first.at >= 0) setStarted(true);
      return;
    }
    live.current += dt;
    if (live.current > FIRST_LIGHT_SECONDS) setDone(true);
  });
  return started && !done && !prefersReducedMotion() ? <Shell /> : null;
}

function Shell() {
  const age = useRef(0);
  const gl = useThree((s) => s.gl);
  const points = useMemo(() => makeFireworks(FIRST_SHELL), []);
  useEffect(() => () => disposeFireworks(points), [points]);
  useFrame(() => lightShell(points, gl, age.current));
  return <primitive object={points} />;
}
