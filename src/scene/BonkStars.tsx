import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Color, type ShaderMaterial } from 'three';
import {
  STARS_PER_CAR,
  createStarPoints,
  startBonk,
  stepBonk,
  writeStars,
  type StarPoints,
} from '../core/bonk.ts';
import { PALETTE } from '../core/palette.ts';
import { otherBonks, visitorBonk } from '../state/bonk.ts';
import { carPose } from '../state/carPose.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { OTHERS_MAX, otherBodies, otherPoses } from '../state/otherCars.ts';
import type { Sim } from '../core/sim.ts';

/** After the AI cars (−1.8) has written its pose, before the cars' models (−1.5) read the bonks. */
const BONK_PRIORITY = -1.6;

// Sized by distance within limits, as the smoke is, and depth-tested at its nearest point.
const STAR_VERTEX = /* glsl */ `
attribute float aSize;
attribute float aFade;
attribute float aSpin;
uniform float uViewHeight;
uniform float uPixelRatio;
varying float vFade;
varying float vSpin;

void main() {
  vFade = aFade;
  vSpin = aSpin;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  float pixels = aSize * projectionMatrix[1][1] * uViewHeight * 0.5 / max(-view.z, 0.01);
  view.z += 0.5 * aSize;
  gl_Position = projectionMatrix * view;
  gl_PointSize = aFade > 0.0 ? clamp(pixels, 3.0, 180.0) * uPixelRatio : 0.0;
}
`;

// A five-pointed cartoon star: a pale middle, a warm body and a dark outline.
const STAR_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
uniform vec3 uCore;
uniform vec3 uLine;
varying float vFade;
varying float vSpin;

void main() {
  vec2 p = (gl_PointCoord - 0.5) * 2.0;
  float c = cos(vSpin);
  float s = sin(vSpin);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  float r = length(p);
  float a = atan(p.x, -p.y);
  float edge = mix(0.42, 0.96, pow(abs(cos(2.5 * a)), 2.5));
  float alpha = vFade * (1.0 - smoothstep(edge - 0.05, edge, r));
  if (alpha <= 0.0) discard;
  vec3 fill = mix(uCore, uColour, smoothstep(0.1, 0.55, r / edge));
  vec3 colour = mix(fill, uLine, smoothstep(edge - 0.2, edge - 0.13, r));
  gl_FragColor = vec4(colour, alpha);
  #include <colorspace_fragment>
}
`;

function starMaterial() {
  return {
    uniforms: {
      uColour: { value: new Color(PALETTE.lampOn) },
      uCore: { value: new Color(PALETTE.kerbWhite) },
      uLine: { value: new Color(PALETTE.carDark) },
      uViewHeight: { value: 1 },
      uPixelRatio: { value: 1 },
    },
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  };
}

function starGeometry(stars: StarPoints): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(stars.positions, 3));
  geometry.setAttribute('aSize', new BufferAttribute(stars.sizes, 1));
  geometry.setAttribute('aFade', new BufferAttribute(stars.fade, 1));
  geometry.setAttribute('aSpin', new BufferAttribute(stars.spin, 1));
  return geometry;
}

const ATTRIBUTES = ['position', 'aSize', 'aFade', 'aSpin'] as const;

/**
 * The cartoon reaction to a touch between the visitor's car and an AI car (`core/bonk.ts`). Each
 * frame it reads the visitor's `sim.bump` and `sim.bumped`; a touch closing fast enough starts
 * both cars' bonks, which their models read to hop and wobble. It draws the stars: a burst at the touch with sparks flung from it,
 * and stars circling each driver's helmet after a hard touch. One `Points`, one draw call.
 * Under reduced motion nothing starts (and the AI cars are not there).
 */
export function BonkStars({ sim }: { sim: Readonly<Sim> }) {
  const stars = useMemo(() => createStarPoints((1 + OTHERS_MAX) * STARS_PER_CAR), []);
  const geometry = useMemo(() => starGeometry(stars), [stars]);
  const look = useMemo(() => starMaterial(), []);
  const shader = useRef<ShaderMaterial>(null);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ gl, size }, delta) => {
    const dt = Math.min(delta, 0.1);
    const still = prefersReducedMotion();
    stepBonk(visitorBonk, dt);
    for (const bonk of otherBonks) stepBonk(bonk, dt);
    const { bump, bumped } = sim;
    if (!still && bumped >= 0 && otherBodies[bumped]!.on && bump.touching) {
      startBonk(visitorBonk, bump.impact, carPose, bump.x, bump.z, true);
      startBonk(otherBonks[bumped]!, bump.impact, otherPoses[bumped]!, bump.x, bump.z, false);
    }
    writeStars(visitorBonk, carPose, stars, 0, still);
    for (let i = 0; i < OTHERS_MAX; i++) {
      writeStars(otherBonks[i]!, otherPoses[i]!, stars, (1 + i) * STARS_PER_CAR, still);
    }
    for (const name of ATTRIBUTES) geometry.getAttribute(name).needsUpdate = true;
    const uniforms = shader.current?.uniforms;
    if (uniforms) {
      uniforms.uViewHeight!.value = size.height;
      uniforms.uPixelRatio!.value = gl.getPixelRatio();
    }
  }, BONK_PRIORITY);

  return (
    <points geometry={geometry} frustumCulled={false} renderOrder={2}>
      <shaderMaterial ref={shader} args={[look]} />
    </points>
  );
}
