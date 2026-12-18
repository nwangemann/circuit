import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  Vector3,
  Vector4,
  type Group,
  type ShaderMaterial,
} from 'three';
import { PALETTE } from '../core/palette.ts';
import {
  AFTERGLOW,
  GLOW,
  SKY_RADIUS,
  SKY_STOPS,
  STARS,
  createStarfield,
  glowDirection,
  moonDirections,
  type GlowLobe,
} from '../core/sky.ts';
import { LOOK_ON } from '../state/look.ts';
import { prefersReducedMotion } from '../state/motion.ts';

const RAD = Math.PI / 180;

const SKY_VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// The gradient eases from each stop to the next by the height of the view direction. Each lobe
// of glow is measured in bearing and elevation from its centre, with bearing counted for less,
// so it lies along the horizon. The afterglow adds cloud and a moon. A little noise hides the
// steps of 8-bit colour.
const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uColours[STOPS];
uniform float uStops[STOPS];
uniform vec3 uLobeColour[LOBES];
// Per lobe: elevation of its centre, radius, sideways spread, strength.
uniform vec4 uLobe[LOBES];
#ifdef AFTERGLOW
uniform float uTime;
uniform vec3 uCloudLit;
uniform vec3 uCloudDark;
// Elevation band (sines), then scale and stretch; then clear, soft, opacity, drift per second.
uniform vec4 uCloudBand;
uniform vec4 uCloud;
uniform vec3 uMoonColour;
uniform vec3 uMoonDir;
uniform vec3 uMoonCut;
// Disc radius, halo radius (radians), halo strength.
uniform vec3 uMoon;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x),
        mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
        mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amp * noise(p);
    p = p * 2.03 + 7.1;
    amp *= 0.5;
  }
  return sum;
}
#endif
varying vec3 vDirection;

void main() {
  vec3 d = normalize(vDirection);
  vec3 colour = uColours[0];
  for (int i = 1; i < STOPS; i++) {
    colour = mix(colour, uColours[i], smoothstep(uStops[i - 1], uStops[i], d.y));
  }

  float bearing = atan(d.x, -d.z);
  float elevation = asin(clamp(d.y, -1.0, 1.0));
  float lit = 0.0;
  for (int i = 0; i < LOBES; i++) {
    float away = length(vec2(bearing / uLobe[i].z, elevation - uLobe[i].x)) / uLobe[i].y;
    float reach = exp(-4.0 * away * away);
    colour = mix(colour, uLobeColour[i], uLobe[i].w * reach);
    if (i == LIT_BY) lit = reach;
  }

#ifdef AFTERGLOW
  // Streaks of cloud: noise on the direction itself, squeezed flat, so there is no seam.
  vec3 q = vec3(d.x, d.y * uCloudBand.w, d.z) * uCloudBand.z + vec3(uTime * uCloud.w, 0.0, 0.0);
  float cover = smoothstep(uCloud.x, uCloud.x + uCloud.y, fbm(q) * 1.6);
  float band = smoothstep(uCloudBand.x, uCloudBand.x + 0.05, d.y)
    * (1.0 - smoothstep(uCloudBand.y * 0.45, uCloudBand.y, d.y));
  vec3 cloud = mix(uCloudDark, uCloudLit, clamp(lit * 1.6, 0.0, 1.0));
  colour = mix(colour, cloud, cover * band * uCloud.z * mix(0.55, 1.0, lit));

  // The moon: a disc with a second, dark disc over most of it, and soft light round it.
  float fromMoon = acos(clamp(dot(d, uMoonDir), -1.0, 1.0));
  float fromCut = acos(clamp(dot(d, uMoonCut), -1.0, 1.0));
  float edge = uMoon.x * 0.06;
  float crescent = (1.0 - smoothstep(uMoon.x - edge, uMoon.x, fromMoon))
    * smoothstep(uMoon.x - edge, uMoon.x, fromCut);
  float halo = fromMoon / uMoon.y;
  colour += uMoonColour * (crescent * 1.5 + uMoon.z * exp(-4.0 * halo * halo));
#endif

  gl_FragColor = vec4(colour, 1.0);
  #include <colorspace_fragment>
  vec3 p = fract(gl_FragCoord.xyx * 0.1031);
  p += dot(p, p.yzx + 33.33);
  gl_FragColor.rgb += (fract((p.x + p.y) * p.z) - 0.5) / 255.0;
}
`;

// A star brightens with its height in the sky and dims a little as it twinkles.
const STAR_VERTEX = /* glsl */ `
attribute float aSize;
attribute float aPhase;
uniform float uTime;
uniform float uPixelRatio;
uniform float uFloor;
uniform float uFull;
uniform float uTwinkleRate;
uniform float uTwinkleDepth;
varying float vAlpha;

void main() {
  float height = smoothstep(uFloor, uFull, position.y);
  float twinkle = 1.0 - uTwinkleDepth * (0.5 + 0.5 * sin(uTime * uTwinkleRate + aPhase));
  vAlpha = height * twinkle;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uPixelRatio;
}
`;

const STAR_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
varying float vAlpha;

void main() {
  gl_FragColor = vec4(uColour, vAlpha);
  #include <colorspace_fragment>
}
`;

const lobeVector = (l: GlowLobe) =>
  new Vector4(
    Math.asin(glowDirection(l.elevationDeg)[1]),
    (l.widthDeg / 2) * RAD,
    l.spread,
    l.strength,
  );

function skyMaterial() {
  const lobes: readonly GlowLobe[] = LOOK_ON ? AFTERGLOW.lobes : [GLOW];
  const { clouds, moon } = AFTERGLOW;
  const dirs = moonDirections();
  return {
    defines: {
      STOPS: SKY_STOPS.length,
      LOBES: lobes.length,
      LIT_BY: AFTERGLOW.litBy,
      ...(LOOK_ON ? { AFTERGLOW: 1 } : {}),
    },
    uniforms: {
      uColours: { value: SKY_STOPS.map((s) => new Color(PALETTE[s.colour])) },
      uStops: { value: SKY_STOPS.map((s) => s.h) },
      uLobeColour: { value: lobes.map((l) => new Color(PALETTE[l.colour])) },
      uLobe: { value: lobes.map(lobeVector) },
      uTime: { value: 0 },
      uCloudLit: { value: new Color(PALETTE[clouds.lit]) },
      uCloudDark: { value: new Color(PALETTE[clouds.dark]) },
      uCloudBand: {
        value: new Vector4(
          Math.sin(clouds.minElevationDeg * RAD),
          Math.sin(clouds.maxElevationDeg * RAD),
          clouds.scale,
          clouds.stretch,
        ),
      },
      uCloud: {
        value: new Vector4(clouds.clear, clouds.soft, clouds.opacity, 1 / clouds.driftPeriod),
      },
      uMoonColour: { value: new Color(PALETTE[moon.colour]) },
      uMoonDir: { value: new Vector3(...dirs.moon) },
      uMoonCut: { value: new Vector3(...dirs.cut) },
      uMoon: { value: new Vector3(moon.radiusDeg * RAD, moon.haloDeg * RAD, moon.halo) },
    },
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    side: BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  };
}

function starMaterial() {
  return {
    uniforms: {
      uColour: { value: new Color(PALETTE[STARS.colour]) },
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uFloor: { value: Math.sin(STARS.minElevationDeg * RAD) },
      uFull: { value: Math.sin(STARS.fullElevationDeg * RAD) },
      uTwinkleRate: { value: (2 * Math.PI) / STARS.twinklePeriod },
      uTwinkleDepth: { value: STARS.twinkleDepth },
    },
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  };
}

function starGeometry() {
  const field = createStarfield(LOOK_ON ? AFTERGLOW.stars : STARS.count);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(field.positions, 3));
  geometry.setAttribute('aSize', new BufferAttribute(field.sizes, 1));
  geometry.setAttribute('aPhase', new BufferAttribute(field.phases, 1));
  return geometry;
}

/**
 * The blue-hour sky (`core/sky.ts`): a gradient from the teal horizon to deep blue overhead, a
 * glow low toward −Z behind the name sign, and stars that come out higher up. It is drawn on a
 * sphere that moves with the camera, so it shows no parallax, and it ignores fog and tone
 * mapping, so its colours are the palette's own. Under reduced motion the stars do not twinkle.
 * With the lit look (`?look`) it is the afterglow: three lobes of sunset behind the sign, slow
 * streaks of cloud that catch it, a crescent moon and more stars.
 */
export function Sky() {
  const root = useRef<Group>(null);
  const starsMaterial = useRef<ShaderMaterial>(null);
  const skyRef = useRef<ShaderMaterial>(null);
  const sky = useMemo(() => skyMaterial(), []);
  const star = useMemo(() => starMaterial(), []);
  const stars = useMemo(() => starGeometry(), []);
  useEffect(() => () => stars.dispose(), [stars]);
  const scratch = useMemo(() => new Vector3(), []);

  useFrame(({ camera, gl }, delta) => {
    root.current?.position.copy(camera.getWorldPosition(scratch));
    const uniforms = starsMaterial.current?.uniforms;
    if (!uniforms) return;
    uniforms.uPixelRatio!.value = gl.getPixelRatio();
    if (prefersReducedMotion()) return;
    uniforms.uTime!.value += delta;
    const skyUniforms = skyRef.current?.uniforms;
    if (skyUniforms) skyUniforms.uTime!.value += delta;
  });

  return (
    <group ref={root}>
      <mesh renderOrder={-2} frustumCulled={false}>
        <sphereGeometry args={[SKY_RADIUS, 32, 16]} />
        <shaderMaterial ref={skyRef} args={[sky]} />
      </mesh>
      <points geometry={stars} scale={SKY_RADIUS * 0.98} renderOrder={-1} frustumCulled={false}>
        <shaderMaterial ref={starsMaterial} args={[star]} />
      </points>
    </group>
  );
}
