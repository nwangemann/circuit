import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  HalfFloatType,
  Matrix4,
  NotEqualStencilFunc,
  PerspectiveCamera,
  Plane,
  ReplaceStencilOp,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Camera,
  type Mesh,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { WET } from '../core/layout.ts';
import { WET_LOOK } from '../core/look.ts';
import { RAIN } from '../core/rain.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { QUALITY_OF } from '../state/tier.ts';
import { joined, pavedMesh, ribbon } from '../core/ribbon.ts';
import { FOG } from '../core/sky.ts';
import { TRACK, TRACK_HALF_WIDTH } from '../core/track.ts';
import { toGeometry } from './flatGeometry.ts';

/** After everything that moves, before the lit look draws the frame (`Look.tsx`, priority 1). */
const MIRROR_PRIORITY = 0.5;

/** Above the tarmac's layers and below the paint's (`Ground.tsx`). */
const WET_OFFSET = -5;

/**
 * The wet ground as one mesh: the whole track and every paved shape. The shapes overlap, and
 * the surface adds its light to the picture, so the material marks each pixel it draws and
 * draws none twice (`ONCE`).
 */
function wetGeometry() {
  return toGeometry(
    joined(ribbon(TRACK, TRACK_HALF_WIDTH, WET_LOOK.y), pavedMesh(WET.paved, WET_LOOK.y)),
  );
}

const NOISE = /* glsl */ `
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// How much of the light the surface mirrors here: more at a grazing angle, less on a dry
// patch, and none where the fog has taken the ground.
float wetShare(vec3 world, vec3 toCamera, float distance) {
  float c = clamp(toCamera.y / distance, 0.0, 1.0);
  float mirror = uWet.x + uWet.y * pow(1.0 - c, 3.0);
  float damp = mix(uPatch.z, 1.0, smoothstep(0.3, 0.7, noise(world.xz / uPatch.y)));
  return mirror * damp * (1.0 - smoothstep(uFade.x, uFade.y, distance));
}
`;

const WET_VERTEX = /* glsl */ `
uniform mat4 uTextureMatrix;
varying vec4 vUv;
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vUv = uTextureMatrix * world;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

// The mirror image, bent a little by ripples and smeared toward the viewer, as wet tarmac
// stretches a lamp into a streak.
const RAIN_DEFINES = /* glsl */ `
#define RAIN_MIN ${RAIN.rings.minPeriod.toFixed(3)}
#define RAIN_MAX ${RAIN.rings.maxPeriod.toFixed(3)}
#define RAIN_LIFE ${RAIN.rings.life.toFixed(3)}
#define RAIN_WIDTH ${RAIN.rings.width.toFixed(3)}
#define RAIN_RADIUS ${RAIN.rings.radius.toFixed(3)}
`;

const MIRROR_FRAGMENT =
  RAIN_DEFINES +
  /* glsl */ `
uniform sampler2D tMirror;
// facing, grazing, smear, ripple
uniform vec4 uWet;
// ripple span, patch span, dry share
uniform vec3 uPatch;
uniform vec2 uFade;
// time, 1 / cell, bend, fade distance
uniform vec4 uRain;
varying vec4 vUv;
varying vec3 vWorld;
${NOISE}
// Rings of rain: one drop a cell, at a place and a period of its own, that spreads and fades.
vec2 rainBend(vec2 p, float distance) {
  vec2 cell = floor(p * uRain.y);
  vec2 place = (cell + vec2(hash(cell + 3.1), hash(cell + 7.7))) / uRain.y;
  float period = mix(RAIN_MIN, RAIN_MAX, hash(cell + 11.3));
  float age = fract(uRain.x / period + hash(cell + 17.9)) * period;
  if (age >= RAIN_LIFE) return vec2(0.0);
  vec2 away = p - place;
  float d = length(away);
  float w = smoothstep(RAIN_WIDTH, 0.0, abs(d - RAIN_RADIUS * age / RAIN_LIFE)) * (1.0 - age / RAIN_LIFE);
  float fade = 1.0 - smoothstep(uRain.w * 0.5, uRain.w, distance);
  return away / max(d, 0.001) * w * uRain.z * fade;
}
void main() {
  vec3 toCamera = cameraPosition - vWorld;
  float distance = length(toCamera);
  // Ripples: the image is bent a little sideways, and the smear is longer in some places than
  // in others. Both calm with distance, where one pixel covers many ripples.
  vec2 at = vWorld.xz / uPatch.x;
  float near = clamp(12.0 / distance, 0.2, 1.0);
  vec2 uv = vUv.xy / vUv.w + vec2((noise(at) - 0.5) * uWet.w * near, 0.0) + rainBend(vWorld.xz, distance);
  // Close to, the image is nearly sharp: a long smear there turns a lamp overhead into a slab.
  float smear = uWet.z * mix(0.6, 1.4, noise(at * 0.37 + 9.0)) * clamp(distance / 30.0, 0.2, 1.0);
  // Twelve samples up the picture from just under the true image, started at a different
  // height in each pixel so the steps between them show as grain, not as repeats.
  float start = hash(gl_FragCoord.xy);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 12; i++) {
    float t = (float(i) + start) / 12.0;
    float weight = 1.0 - 0.85 * t;
    sum += texture2D(tMirror, uv + vec2(0.0, mix(-0.3, 1.7, t) * smear)).rgb * weight;
    total += weight;
  }
  sum /= total;
  gl_FragColor = vec4(sum * wetShare(vWorld, toCamera, distance), 1.0);
  #include <colorspace_fragment>
}`;

const SHARED_UNIFORMS = () => ({
  uTextureMatrix: { value: new Matrix4() },
  uWet: {
    value: new Vector4(WET_LOOK.facing, WET_LOOK.grazing, WET_LOOK.smear, WET_LOOK.ripple),
  },
  uPatch: { value: new Vector3(WET_LOOK.rippleSpan, WET_LOOK.patchSpan, WET_LOOK.patchDry) },
  uFade: { value: new Vector2(FOG.near, FOG.far) },
  uRain: { value: new Vector4(0, 1 / RAIN.rings.cell, RAIN.rings.bend, RAIN.rings.fade) },
});

/**
 * Draw a pixel only where the wet ground has not been drawn this frame, and mark it. Needs a
 * stencil buffer on what the frame is drawn into (`Look.tsx`).
 */
const ONCE = {
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: NotEqualStencilFunc,
  stencilZPass: ReplaceStencilOp,
} as const;

const SURFACE = {
  ...ONCE,
  vertexShader: WET_VERTEX,
  transparent: true,
  blending: AdditiveBlending,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: WET_OFFSET,
  polygonOffsetUnits: WET_OFFSET,
} as const;

interface Mirror {
  target: WebGLRenderTarget;
  material: ShaderMaterial;
  camera: PerspectiveCamera;
}

function createMirror(): Mirror {
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  const material = new ShaderMaterial({
    ...SURFACE,
    uniforms: { ...SHARED_UNIFORMS(), tMirror: { value: target.texture } },
    fragmentShader: MIRROR_FRAGMENT,
  });
  return { target, material, camera: new PerspectiveCamera() };
}

const UP = new Vector3(0, 1, 0);
const position = new Vector3();
const ahead = new Vector3();
const rotation = new Matrix4();
const plane = new Plane();
const clip = new Vector4();
const q = new Vector4();
const size = new Vector2();

/**
 * Draws the scene as the wet ground sees it: from the camera's mirror image under the ground,
 * with everything below the surface cut away (the oblique near plane of three's own
 * `Reflector`, which this follows). Leaves the picture in the mirror's target and the matrix
 * that finds a point of the ground in it in the surface's material.
 */
function drawMirror(
  m: Mirror,
  surface: Object3D,
  gl: WebGLRenderer,
  scene: Scene,
  camera: Camera,
): void {
  gl.getDrawingBufferSize(size).multiplyScalar(QUALITY_OF.mirrorScale).floor();
  if (m.target.width !== size.x || m.target.height !== size.y) m.target.setSize(size.x, size.y);

  camera.updateMatrixWorld();
  const y = WET_LOOK.y;
  const mirror = m.camera;
  position.setFromMatrixPosition(camera.matrixWorld);
  rotation.extractRotation(camera.matrixWorld);
  ahead.set(0, 0, -1).applyMatrix4(rotation).add(position);
  mirror.position.set(position.x, 2 * y - position.y, position.z);
  mirror.up.set(0, 1, 0).applyMatrix4(rotation).reflect(UP);
  mirror.lookAt(ahead.x, 2 * y - ahead.y, ahead.z);
  mirror.far = (camera as PerspectiveCamera).far;
  mirror.updateMatrixWorld();
  mirror.projectionMatrix.copy(camera.projectionMatrix);

  const texture = m.material.uniforms.uTextureMatrix!.value as Matrix4;
  texture.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  texture.multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);

  // The near plane becomes the wet surface, so nothing under it is drawn.
  plane.set(UP, -y).applyMatrix4(mirror.matrixWorldInverse);
  clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const p = mirror.projectionMatrix.elements;
  q.set(
    (Math.sign(clip.x) + p[8]!) / p[0]!,
    (Math.sign(clip.y) + p[9]!) / p[5]!,
    -1,
    (1 + p[10]!) / p[14]!,
  );
  clip.multiplyScalar(2 / clip.dot(q));
  p[2] = clip.x;
  p[6] = clip.y;
  p[10] = clip.z + 1;
  p[14] = clip.w;

  show(surface, false);
  gl.setRenderTarget(m.target);
  gl.render(scene, mirror);
  gl.setRenderTarget(null);
  show(surface, true);
}

/** Advance the rain's clock; with reduced motion the rings stand still and unbent. */
function setRain(m: Mirror, time: number): void {
  const rain = m.material.uniforms.uRain!.value as Vector4;
  const still = prefersReducedMotion();
  rain.x = still ? 0 : time;
  rain.z = still ? 0 : RAIN.rings.bend;
}

function show(o: Object3D, visible: boolean): void {
  o.visible = visible;
}

/**
 * Wet tarmac as a true mirror: the scene is drawn a second time, upside down and at half size,
 * and the wet ground shows that picture, smeared and rippled, over its own colour.
 */
export function WetMirror() {
  const mirror = useMemo(() => createMirror(), []);
  const geometry = useMemo(() => wetGeometry(), []);
  const surface = useRef<Mesh>(null);
  useEffect(
    () => () => {
      mirror.target.dispose();
      mirror.material.dispose();
      geometry.dispose();
    },
    [mirror, geometry],
  );
  useFrame(({ gl, scene, camera, clock }) => {
    setRain(mirror, clock.elapsedTime);
    if (surface.current) drawMirror(mirror, surface.current, gl, scene, camera);
  }, MIRROR_PRIORITY);
  return <mesh ref={surface} geometry={geometry} material={mirror.material} renderOrder={2} />;
}
