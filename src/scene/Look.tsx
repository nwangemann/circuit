import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  HalfFloatType,
  LineBasicMaterial,
  MeshBasicMaterial,
  PointsMaterial,
  ShaderMaterial,
  SpriteMaterial,
  Vector2,
  WebGLRenderTarget,
  type Material,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { LOOK } from '../core/look.ts';
import { WET_ON } from '../state/look.ts';
import { Atmosphere } from './Atmosphere.tsx';
import { WetMirror } from './Wet.tsx';

/** After everything else in the frame. A positive priority also hands the drawing to this. */
const DRAW_PRIORITY = 1;

/** After the camera director (−1), before the frame is drawn. */
const HOLD_PRIORITY = -0.5;
const HELD_CAMERA = (() => {
  const v = new URLSearchParams(window.location.search).get('cam')?.split(',').map(Number);
  return v?.length === 6 && v.every(Number.isFinite) ? v : null;
})();

const GRADE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** The last pass: vignette, the tone curve of `core/look.ts`, sRGB, and a little dither. */
const GRADE_FRAGMENT = /* glsl */ `
uniform sampler2D tScene;
uniform float knee;
uniform vec3 vignette;
varying vec2 vUv;
vec3 shoulder(vec3 x) {
  vec3 over = max(x - knee, 0.0);
  float room = 1.0 - knee;
  return min(x, vec3(knee)) + room * (1.0 - exp(-over / room));
}
void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
  float t = clamp((distance(vUv, vec2(0.5)) - vignette.y) / (vignette.z - vignette.y), 0.0, 1.0);
  c *= 1.0 - vignette.x * t * t * (3.0 - 2.0 * t);
  gl_FragColor = vec4(shoulder(c), 1.0);
  #include <colorspace_fragment>
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor.rgb += (n - 0.5) / 255.0;
}`;

interface Pipeline {
  target: WebGLRenderTarget;
  bloom: UnrealBloomPass;
  quad: FullScreenQuad;
  grade: ShaderMaterial;
}

function createPipeline(): Pipeline {
  // Half floats, so a boosted lamp keeps its brightness for the bloom; multisampled, since the
  // canvas's own antialiasing does not reach a render target.
  const target = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    samples: 4,
    // The wet ground draws each pixel once (`Wet.tsx`).
    stencilBuffer: true,
  });
  const bloom = new UnrealBloomPass(new Vector2(1, 1), LOOK.strength, LOOK.radius, LOOK.threshold);
  const highPass = bloom.highPassUniforms as { smoothWidth: { value: number } };
  highPass.smoothWidth.value = LOOK.thresholdSoft;
  // Judge brightness by the strongest channel, not by luminance: a saturated pink or teal lamp
  // is as much a light as a white one, and luminance would pass over it.
  const filter = bloom.materialHighPassFilter;
  filter.fragmentShader = filter.fragmentShader.replace(
    'luminance( texel.xyz )',
    'max( texel.r, max( texel.g, texel.b ) )',
  );
  const grade = new ShaderMaterial({
    uniforms: {
      tScene: { value: target.texture },
      knee: { value: LOOK.knee },
      vignette: { value: [LOOK.vignette, LOOK.vignetteFrom, LOOK.vignetteTo] },
    },
    vertexShader: GRADE_VERTEX,
    fragmentShader: GRADE_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });
  return { target, bloom, quad: new FullScreenQuad(grade), grade };
}

function resize(p: Pipeline, gl: WebGLRenderer, size: Vector2): void {
  gl.getDrawingBufferSize(size);
  if (p.target.width === size.x && p.target.height === size.y) return;
  p.target.setSize(size.x, size.y);
  p.bloom.setSize(size.x, size.y);
}

function dispose(p: Pipeline): void {
  p.target.dispose();
  p.bloom.dispose();
  p.quad.dispose();
  p.grade.dispose();
}

type Unlit = MeshBasicMaterial | LineBasicMaterial | PointsMaterial | SpriteMaterial;

const isUnlit = (m: Material): m is Unlit =>
  m instanceof MeshBasicMaterial ||
  m instanceof LineBasicMaterial ||
  m instanceof PointsMaterial ||
  m instanceof SpriteMaterial;

/**
 * Makes every self-lit colour brighter than white can be, once, so the bloom finds the lamps,
 * strips and the name and nothing else. Additive halos are left as they are: they are
 * already glow.
 */
function boostUnlit(root: Object3D): void {
  root.traverse((o) => {
    const material = (o as { material?: Material | Material[] }).material;
    for (const m of Array.isArray(material) ? material : material ? [material] : []) {
      if (!isUnlit(m) || m.blending === AdditiveBlending || m.userData.boosted) continue;
      // A picture (a screen, a board, the monogram) is read, not looked at as a lamp.
      if ('map' in m && m.map) continue;
      m.color.multiplyScalar(LOOK.boost);
      m.userData.boosted = true;
    }
  });
}

/**
 * The lit look, under trial with `?look`: the scene is drawn into a half-float target, bright
 * things bleed light (three's own bloom pass), and a last pass applies the tone curve and the
 * vignette. Takes over the drawing from React Three Fiber. Renders nothing itself.
 */
export default function Look() {
  const scene = useThree((s) => s.scene);
  const pipeline = useMemo(() => createPipeline(), []);
  const size = useMemo(() => new Vector2(), []);
  useEffect(() => () => dispose(pipeline), [pipeline]);
  useEffect(() => {
    // After the scene's own effects, and again shortly after, for anything mounted late.
    boostUnlit(scene);
    const later = window.setTimeout(() => boostUnlit(scene), 1500);
    return () => window.clearTimeout(later);
  }, [scene]);

  // For judging a frame the site's own camera never takes: `?cam=x,y,z,tx,ty,tz` holds the
  // camera there, after the director has placed it.
  useFrame(({ camera }) => {
    if (!HELD_CAMERA) return;
    const [x, y, z, tx, ty, tz] = HELD_CAMERA;
    camera.position.set(x!, y!, z!);
    camera.lookAt(tx!, ty!, tz!);
  }, HOLD_PRIORITY);

  useFrame(({ gl, scene: s, camera }) => {
    resize(pipeline, gl, size);
    gl.setRenderTarget(pipeline.target);
    gl.render(s, camera);
    pipeline.bloom.render(gl, pipeline.target, pipeline.target, 0, false);
    gl.setRenderTarget(null);
    pipeline.quad.render(gl);
  }, DRAW_PRIORITY);
  return (
    <>
      <Atmosphere />
      {WET_ON && <WetMirror />}
    </>
  );
}
