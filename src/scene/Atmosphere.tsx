import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  InstancedMesh,
  LineSegments,
  Matrix4,
  PlaneGeometry,
  Points,
  Quaternion,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';
import { GARAGE, SPILL } from '../core/layout.ts';
import { AIR } from '../core/look.ts';
import { PALETTE } from '../core/palette.ts';
import { RAIN } from '../core/rain.ts';
import { MASTS, mastSpots } from '../core/scatter.ts';
import { seededRandom } from '../core/sky.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { show } from '../state/overture.ts';
import { QUALITY_OF, TIER } from '../state/tier.ts';
import { useShow } from './useShow.ts';

const MAST_SPOTS = mastSpots();
const DOWN = new Vector3(0, -1, 0);

/** Where a mast's lamp is, and the way its light falls: down, leaning toward the track. */
function beam(m: (typeof MAST_SPOTS)[number]) {
  const lean = AIR.cone.lean;
  return {
    from: new Vector3(m.x, MASTS.height + 0.4, m.z),
    along: new Vector3(Math.sin(m.facing) * lean, -1, Math.cos(m.facing) * lean).normalize(),
  };
}

const SHARED = { transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false };

const CONE_VERTEX = /* glsl */ `
varying float vAlong;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vAlong = -position.y;
  mat4 placed = modelMatrix * instanceMatrix;
  vec4 world = placed * vec4(position, 1.0);
  vNormal = mat3(placed) * normal;
  vView = cameraPosition - world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

// Brightest at the lamp and seen through the middle of the cone; nothing at its rim or its foot.
const CONE_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
uniform vec3 uCone;
varying float vAlong;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  float through = pow(abs(dot(normalize(vNormal), normalize(vView))), uCone.y);
  float a = through * pow(clamp(1.0 - vAlong, 0.0, 1.0), uCone.z) * uCone.x;
  gl_FragColor = vec4(uColour * a, 1.0);
  #include <colorspace_fragment>
}`;

/** A cone of lit air under each floodlight: one instanced mesh. */
function makeCones(): InstancedMesh {
  const { length, radius, strength, edge, fall } = AIR.cone;
  // Tip at the origin, opening down to a rim of radius 1 at y = −1.
  const geometry = new ConeGeometry(1, 1, 24, 1, true).translate(0, -0.5, 0);
  const material = new ShaderMaterial({
    ...SHARED,
    side: DoubleSide,
    uniforms: {
      uColour: { value: new Color(PALETTE.signWarm) },
      uCone: { value: new Vector3(strength, edge, fall) },
    },
    vertexShader: CONE_VERTEX,
    fragmentShader: CONE_FRAGMENT,
  });
  const mesh = new InstancedMesh(geometry, material, MAST_SPOTS.length);
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const size = new Vector3(radius, length, radius);
  MAST_SPOTS.forEach((m, i) => {
    const { from, along } = beam(m);
    mesh.setMatrixAt(i, matrix.compose(from, turn.setFromUnitVectors(DOWN, along), size));
  });
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

const MOTE_VERTEX = /* glsl */ `
attribute vec3 aSeed;
uniform float uTime;
// size in metres, largest size in pixels, half the picture's height in pixels
uniform vec3 uMote;
varying float vLevel;
void main() {
  float t = uTime * aSeed.z + aSeed.x;
  vec3 p = position + vec3(cos(t), 0.4 * sin(0.7 * t + aSeed.x), sin(t)) * aSeed.y;
  vec4 view = viewMatrix * modelMatrix * vec4(p, 1.0);
  gl_PointSize = min(uMote.y, uMote.x * uMote.z / -view.z);
  vLevel = 0.6 + 0.4 * sin(1.7 * t);
  gl_Position = projectionMatrix * view;
}`;

const MOTE_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
varying float vLevel;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(uColour * vLevel * (1.0 - smoothstep(0.2, 1.0, d)), 1.0);
  #include <colorspace_fragment>
}`;

/** Motes turning slowly in the upper part of each cone, where its light is strongest. */
function makeMotes(): Points {
  const { perCone, size, maxPixels, strength, drift } = AIR.motes;
  const count = MAST_SPOTS.length * perCone;
  const xyz = new Float32Array(count * 3);
  const seed = new Float32Array(count * 3);
  const random = seededRandom(AIR.motes.seed);
  const across = new Vector3();
  const other = new Vector3();
  MAST_SPOTS.forEach((m, k) => {
    const { from, along } = beam(m);
    across.crossVectors(along, DOWN).normalize();
    other.crossVectors(along, across);
    for (let j = 0; j < perCone; j++) {
      const i = (k * perCone + j) * 3;
      const far = (0.08 + 0.55 * random()) * AIR.cone.length;
      const r = Math.sqrt(random()) * AIR.cone.radius * (far / AIR.cone.length) * 0.8;
      const a = random() * Math.PI * 2;
      xyz[i] = from.x + along.x * far + (across.x * Math.cos(a) + other.x * Math.sin(a)) * r;
      xyz[i + 1] = from.y + along.y * far + (across.y * Math.cos(a) + other.y * Math.sin(a)) * r;
      xyz[i + 2] = from.z + along.z * far + (across.z * Math.cos(a) + other.z * Math.sin(a)) * r;
      seed[i] = random() * Math.PI * 2;
      seed[i + 1] = drift * (0.4 + 0.6 * random());
      seed[i + 2] = 0.15 + 0.25 * random();
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(xyz, 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seed, 3));
  const material = new ShaderMaterial({
    ...SHARED,
    uniforms: {
      uTime: { value: 0 },
      uColour: { value: new Color(PALETTE.signWarm).multiplyScalar(strength) },
      uMote: { value: new Vector3(size, maxPixels, 360) },
    },
    vertexShader: MOTE_VERTEX,
    fragmentShader: MOTE_FRAGMENT,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 1;
  return points;
}

const RAIN_VERTEX = /* glsl */ `
// lamp to a point across the cone's foot (metres); phase, which end, share of the radius
attribute vec3 aReach;
attribute vec3 aStreak;
uniform float uTime;
// cone length, fall speed, streak length, slant (tan)
uniform vec4 uRain;
varying float vLevel;
void main() {
  float fall = mod(uTime * uRain.y + aStreak.x * uRain.x, uRain.x);
  float depth = fall / uRain.x;
  vec3 p = position + aReach * depth;
  p.y = position.y - fall - aStreak.y * uRain.z;
  p.x += aStreak.y * uRain.z * uRain.w;
  vLevel = (1.0 - aStreak.z * aStreak.z) * smoothstep(0.0, 0.2, depth) * (1.0 - 0.6 * aStreak.y);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0);
}`;

const RAIN_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
varying float vLevel;
void main() {
  gl_FragColor = vec4(uColour * vLevel, 1.0);
  #include <colorspace_fragment>
}`;

/** Thin streaks falling inside each cone: seen where a lamp lights the rain. */
function makeRain(): LineSegments {
  const { count, length, speed, slantDeg, strength } = RAIN.streaks;
  const per = Math.floor(count[TIER] / MAST_SPOTS.length);
  const total = MAST_SPOTS.length * per;
  const xyz = new Float32Array(total * 6);
  const reach = new Float32Array(total * 6);
  const streak = new Float32Array(total * 6);
  const random = seededRandom(AIR.motes.seed + 7);
  const across = new Vector3();
  const other = new Vector3();
  MAST_SPOTS.forEach((m, k) => {
    const { from, along } = beam(m);
    across.crossVectors(along, DOWN).normalize();
    other.crossVectors(along, across);
    for (let j = 0; j < per; j++) {
      const share = Math.sqrt(random());
      const a = random() * Math.PI * 2;
      const r = share * AIR.cone.radius;
      const rx = along.x * AIR.cone.length + (across.x * Math.cos(a) + other.x * Math.sin(a)) * r;
      const ry = along.y * AIR.cone.length + (across.y * Math.cos(a) + other.y * Math.sin(a)) * r;
      const rz = along.z * AIR.cone.length + (across.z * Math.cos(a) + other.z * Math.sin(a)) * r;
      const phase = random();
      for (let end = 0; end < 2; end++) {
        const i = ((k * per + j) * 2 + end) * 3;
        xyz[i] = from.x;
        xyz[i + 1] = from.y;
        xyz[i + 2] = from.z;
        reach[i] = rx;
        reach[i + 1] = ry;
        reach[i + 2] = rz;
        streak[i] = phase;
        streak[i + 1] = end;
        streak[i + 2] = share;
      }
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(xyz, 3));
  geometry.setAttribute('aReach', new BufferAttribute(reach, 3));
  geometry.setAttribute('aStreak', new BufferAttribute(streak, 3));
  const material = new ShaderMaterial({
    ...SHARED,
    uniforms: {
      uTime: { value: 0 },
      uColour: { value: new Color(PALETTE.signWarm).multiplyScalar(strength) },
      uRain: {
        value: new Vector4(AIR.cone.length, speed, length, Math.tan((slantDeg * Math.PI) / 180)),
      },
    },
    vertexShader: RAIN_VERTEX,
    fragmentShader: RAIN_FRAGMENT,
  });
  const lines = new LineSegments(geometry, material);
  lines.frustumCulled = false;
  lines.renderOrder = 1;
  return lines;
}

const WORLD_VERTEX = /* glsl */ `
attribute vec2 aGlow;
varying vec3 vWorld;
varying vec2 vGlow;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vGlow = aGlow;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

// Strongest at the garage's opening and along the middle; nothing at the far end or the sides.
const SPILL_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
varying vec2 vGlow;
void main() {
  float a = vGlow.x * vGlow.x * (1.0 - vGlow.y * vGlow.y);
  gl_FragColor = vec4(uColour * a, 1.0);
  #include <colorspace_fragment>
}`;

/** The garage's light on the apron: a wedge on the ground, widening away from the opening. */
function makeSpill() {
  const { x, minZ, maxZ, reach, spread, y } = SPILL;
  const geometry = new BufferGeometry();
  // Opening, then the far end; `aGlow` is (share of the light, −1 to 1 across).
  const xyz = [x, y, minZ, x, y, maxZ, x - reach, y, minZ - spread, x - reach, y, maxZ + spread];
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(xyz), 3));
  geometry.setAttribute(
    'aGlow',
    new BufferAttribute(new Float32Array([1, -1, 1, 1, 0, -1, 0, 1]), 2),
  );
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  const material = new ShaderMaterial({
    ...SHARED,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
    uniforms: { uColour: { value: new Color(PALETTE.lampOn).multiplyScalar(AIR.spill) } },
    vertexShader: WORLD_VERTEX,
    fragmentShader: SPILL_FRAGMENT,
  });
  return { geometry, material };
}

// Patches of mist from layered noise, drifting; thin close to the camera, where a flat layer
// would show as a sheet, gone far off, and never indoors.
const MIST_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
uniform float uTime;
// patch span (metres), strength, drift (metres a second)
uniform vec3 uMist;
uniform vec4 uIndoors;
varying vec3 vWorld;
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
void main() {
  vec2 p = (vWorld.xz + uTime * uMist.z * vec2(1.0, 0.35)) / uMist.x + vWorld.y * 4.0;
  float n = 0.55 * noise(p) + 0.3 * noise(p * 2.1 + 5.0) + 0.15 * noise(p * 4.3 + 11.0);
  float d = distance(cameraPosition, vWorld);
  float a = smoothstep(0.42, 0.75, n) * smoothstep(8.0, 40.0, d) * (1.0 - smoothstep(180.0, 360.0, d));
  vec2 inside = step(uIndoors.xy, vWorld.xz) * step(vWorld.xz, uIndoors.zw);
  a *= 1.0 - inside.x * inside.y;
  gl_FragColor = vec4(uColour * a * uMist.y, 1.0);
  #include <colorspace_fragment>
}`;

function makeMist() {
  const { size, span, strength, drift } = AIR.mist;
  const geometry = new PlaneGeometry(size, size).rotateX(-Math.PI / 2);
  geometry.setAttribute('aGlow', new BufferAttribute(new Float32Array(8), 2));
  const material = new ShaderMaterial({
    ...SHARED,
    side: DoubleSide,
    uniforms: {
      uColour: { value: new Color(PALETTE.skyLight) },
      uTime: { value: 0 },
      uMist: { value: new Vector3(span, strength, drift) },
      uIndoors: {
        value: new Vector4(
          GARAGE.x - GARAGE.deep / 2 - 2,
          GARAGE.z - GARAGE.wide / 2 - 2,
          GARAGE.x + GARAGE.deep / 2 + 2,
          GARAGE.z + GARAGE.wide / 2 + 2,
        ),
      },
    },
    vertexShader: WORLD_VERTEX,
    fragmentShader: MIST_FRAGMENT,
  });
  return { geometry, material };
}

function makeAir() {
  return {
    cones: makeCones(),
    motes: makeMotes(),
    rain: makeRain(),
    spill: makeSpill(),
    mist: makeMist(),
  };
}

const buffer = new Vector2();

/** Moves the mist and the motes on by `dt` seconds, and sizes the motes for the picture. */
function step(air: ReturnType<typeof makeAir>, gl: WebGLRenderer, dt: number): void {
  const motes = (air.motes.material as ShaderMaterial).uniforms;
  (motes.uMote!.value as Vector3).z = gl.getDrawingBufferSize(buffer).y / 2;
  if (prefersReducedMotion()) return;
  motes.uTime!.value += dt;
  air.mist.material.uniforms.uTime!.value += dt;
  (air.rain.material as ShaderMaterial).uniforms.uTime!.value += dt;
}

function dispose(air: ReturnType<typeof makeAir>): void {
  for (const o of [air.cones, air.motes, air.rain]) {
    o.geometry.dispose();
    (o.material as ShaderMaterial).dispose();
  }
  for (const o of [air.spill, air.mist]) {
    o.geometry.dispose();
    o.material.dispose();
  }
}

/** In the opening show the lit air comes up with the masts, and the garage's spill with it. */
function lightAir(air: ReturnType<typeof makeAir>): void {
  let lit = 0;
  for (const mast of show.masts) lit += mast / show.masts.length;
  const cones = (air.cones.material as ShaderMaterial).uniforms;
  (cones.uCone!.value as Vector3).x = AIR.cone.strength * lit;
  air.cones.visible = lit > 0;
  air.motes.visible = lit > 0;
  air.rain.visible = lit > 0;
  ((air.rain.material as ShaderMaterial).uniforms.uColour!.value as Color)
    .set(PALETTE.signWarm)
    .multiplyScalar(RAIN.streaks.strength * lit);
  air.spill.material.visible = show.garage > 0;
  (air.spill.material.uniforms.uColour!.value as Color)
    .set(PALETTE.lampOn)
    .multiplyScalar(AIR.spill * show.garage);
}

/**
 * Light in the air, for the lit look: a cone of lit air under each floodlight with motes turning
 * in it, the garage's light spilling in a wedge across the apron, and low mist drifting over the
 * ground. All added light, in four draw calls and two more for the mist's layers. Under reduced
 * motion nothing drifts.
 */
export function Atmosphere() {
  const air = useMemo(() => makeAir(), []);
  useEffect(() => () => dispose(air), [air]);
  useFrame(({ gl }, dt) => step(air, gl, dt));
  useShow(() => lightAir(air));
  return (
    <>
      <primitive object={air.cones} />
      {QUALITY_OF.motes && <primitive object={air.motes} />}
      {RAIN.streaks.count[TIER] > 0 && !prefersReducedMotion() && <primitive object={air.rain} />}
      <mesh geometry={air.spill.geometry} material={air.spill.material} renderOrder={2} />
      {QUALITY_OF.mist &&
        AIR.mist.heights.map((y) => (
          <mesh
            key={y}
            position={[0, y, 0]}
            geometry={air.mist.geometry}
            material={air.mist.material}
            renderOrder={1}
          />
        ))}
    </>
  );
}
