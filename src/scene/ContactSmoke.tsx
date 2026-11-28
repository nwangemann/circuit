import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Color, type ShaderMaterial } from 'three';
import type { Contact } from '../core/car.ts';
import { PALETTE } from '../core/palette.ts';
import { SMOKE, createSmoke, stepSmoke, type Smoke, type SmokeParams } from '../core/smoke.ts';
import { carPose } from '../state/carPose.ts';
import { prefersReducedMotion } from '../state/motion.ts';

/** After the `Driver` (−2), which fills in the contact, and before the chase camera (−1). */
const SMOKE_PRIORITY = -1.5;

// A particle's size on screen follows its distance, within limits, so one that drifts close to
// the camera never fills the view (as trail's embers are clamped).
const SMOKE_VERTEX = /* glsl */ `
attribute float aSize;
attribute float aFade;
uniform float uViewHeight;
uniform float uPixelRatio;
varying float vFade;

void main() {
  vFade = aFade;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  float pixels = aSize * projectionMatrix[1][1] * uViewHeight * 0.5 / max(-view.z, 0.01);
  // Depth-tested at its nearest point, not its centre, so a puff against a wall is not cut.
  view.z += 0.5 * aSize;
  gl_Position = projectionMatrix * view;
  gl_PointSize = aFade > 0.0 ? clamp(pixels, 2.0, 120.0) * uPixelRatio : 0.0;
}
`;

// A soft round puff: full in the middle, clear at the edge.
const SMOKE_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
varying float vFade;

void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float alpha = vFade * (1.0 - smoothstep(0.35, 1.0, r));
  if (alpha <= 0.0) discard;
  gl_FragColor = vec4(uColour, alpha);
  #include <colorspace_fragment>
}
`;

function smokeMaterial(colour: string) {
  return {
    uniforms: {
      uColour: { value: new Color(colour) },
      uViewHeight: { value: 1 },
      uPixelRatio: { value: 1 },
    },
    vertexShader: SMOKE_VERTEX,
    fragmentShader: SMOKE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  };
}

/** The points read the simulation's own arrays, so a step needs no copying. */
function smokeGeometry(smoke: Smoke): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(smoke.positions, 3));
  geometry.setAttribute('aSize', new BufferAttribute(smoke.sizes, 1));
  geometry.setAttribute('aFade', new BufferAttribute(smoke.fade, 1));
  return geometry;
}

function uploadSmoke(geometry: BufferGeometry): void {
  geometry.getAttribute('position').needsUpdate = true;
  geometry.getAttribute('aSize').needsUpdate = true;
  geometry.getAttribute('aFade').needsUpdate = true;
}

/**
 * Pale smoke where the car touches a wall (`core/smoke.ts`): a burst for a hit, a thin trail
 * while it scrapes. One `Points`, one draw call. `contact` is the simulation's own record,
 * read each frame; under reduced motion a hit shows one still puff. With other `params` and
 * `colour` the same particles are the dust from the wheels on grass, fed by `dustSource`.
 */
export function ContactSmoke({
  contact,
  params = SMOKE,
  colour = PALETTE.garageWall,
}: {
  contact: Readonly<Contact>;
  params?: Readonly<SmokeParams>;
  colour?: string;
}) {
  const smoke = useMemo(() => createSmoke(params), [params]);
  const geometry = useMemo(() => smokeGeometry(smoke), [smoke]);
  const look = useMemo(() => smokeMaterial(colour), [colour]);
  const shader = useRef<ShaderMaterial>(null);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ gl, size }, delta) => {
    stepSmoke(smoke, contact, carPose, Math.min(delta, 0.1), prefersReducedMotion(), params);
    uploadSmoke(geometry);
    const uniforms = shader.current?.uniforms;
    if (uniforms) {
      uniforms.uViewHeight!.value = size.height;
      uniforms.uPixelRatio!.value = gl.getPixelRatio();
    }
  }, SMOKE_PRIORITY);

  return (
    <points geometry={geometry} frustumCulled={false} renderOrder={1}>
      <shaderMaterial ref={shader} args={[look]} />
    </points>
  );
}
