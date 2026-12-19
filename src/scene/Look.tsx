import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  Color,
  HalfFloatType,
  LineBasicMaterial,
  MeshBasicMaterial,
  PointsMaterial,
  ShaderMaterial,
  SpriteMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Material,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { LENS, miniature } from '../core/lens.ts';
import { LOOK } from '../core/look.ts';
import { PALETTE } from '../core/palette.ts';
import { carPose } from '../state/carPose.ts';
import { lens } from '../state/lens.ts';
import { night } from '../state/night.ts';
import { WET_ON } from '../state/look.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { clock } from '../state/overture.ts';
import { currentRoute } from '../state/route.ts';
import { TIER } from '../state/tier.ts';
import { Atmosphere } from './Atmosphere.tsx';
import { WetMirror } from './Wet.tsx';

/** After everything else in the frame. A positive priority also hands the drawing to this. */
const DRAW_PRIORITY = 1;

const GRADE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** The last pass: the night's tint, vignette, the tone curve of `core/look.ts`, sRGB, and a little dither. */
const GRADE_FRAGMENT = /* glsl */ `
uniform sampler2D tScene;
uniform float knee;
uniform vec3 vignette;
uniform vec3 uTilt;
uniform vec2 uTiltBlur;
uniform vec4 uStreak;
uniform sampler2D tFlare;
uniform vec3 uFlare;
uniform vec3 uNight;
varying vec2 vUv;
vec3 shoulder(vec3 x) {
  vec3 over = max(x - knee, 0.0);
  float room = 1.0 - knee;
  return min(x, vec3(knee)) + room * (1.0 - exp(-over / room));
}
void main() {
  vec3 c;
  if (uTiltBlur.x > 0.0001) {
    float r = uTiltBlur.x * smoothstep(uTilt.y, uTilt.y + uTilt.z, abs(vUv.y - uTilt.x));
    vec3 sum = vec3(0.0);
    for (int i = 0; i < TILT_TAPS; i++) {
      float fi = float(i);
      float rad = sqrt((fi + 0.5) / float(TILT_TAPS)) * r;
      float a = fi * 2.39996;
      vec2 off = vec2(cos(a) * uTiltBlur.y, sin(a)) * rad;
      sum += texture2D(tScene, vUv + off).rgb;
    }
    c = sum / float(TILT_TAPS);
  } else {
    c = texture2D(tScene, vUv).rgb;
  }
  if (uStreak.z > 0.0001) {
    vec2 dir = vUv - uStreak.xy;
    float mask = smoothstep(uStreak.w, uStreak.w + 0.25, length(dir));
    vec3 sum = vec3(0.0);
    for (int k = 0; k < 8; k++) {
      sum += texture2D(tScene, vUv - dir * uStreak.z * mask * (float(k) / 8.0)).rgb;
    }
    c = sum / 8.0;
  }
  c *= uNight;
  c += texture2D(tFlare, vUv).rgb * uFlare;
  float t = clamp((distance(vUv, vec2(0.5)) - vignette.y) / (vignette.z - vignette.y), 0.0, 1.0);
  c *= 1.0 - vignette.x * t * t * (3.0 - 2.0 * t);
  gl_FragColor = vec4(shoulder(c), 1.0);
  #include <colorspace_fragment>
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor.rgb += (n - 0.5) / 255.0;
}`;

/** Mean of taps spread along x, weighted to the middle: the bright picture drawn as a streak. */
const FLARE_FRAGMENT = /* glsl */ `
uniform sampler2D tBright;
uniform float uReach;
varying vec2 vUv;
void main() {
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < FLARE_TAPS; i++) {
    float f = (float(i) + 0.5) / float(FLARE_TAPS) * 2.0 - 1.0;
    float w = 1.0 - abs(f);
    sum += texture2D(tBright, vUv + vec2(f * uReach, 0.0)).rgb * w;
    total += w;
  }
  gl_FragColor = vec4(sum / total, 1.0);
}`;

// Lamp flares are off in the default look (ADR 21); `?lens=flare` brings them back on high.
const FLARE_ON =
  TIER === 'high' && new URLSearchParams(window.location.search).get('lens') === 'flare';

interface Pipeline {
  target: WebGLRenderTarget;
  bloom: UnrealBloomPass;
  quad: FullScreenQuad;
  grade: ShaderMaterial;
  flareTarget: WebGLRenderTarget;
  flare: ShaderMaterial;
  flareQuad: FullScreenQuad;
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
  const flareTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  const flare = new ShaderMaterial({
    uniforms: {
      tBright: { value: bloom.renderTargetBright.texture },
      uReach: { value: LENS.flare.reach },
    },
    defines: { FLARE_TAPS: LENS.flare.taps },
    vertexShader: GRADE_VERTEX,
    fragmentShader: FLARE_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });
  const tint = new Color(PALETTE.livery).lerp(new Color(1, 1, 1), 0.5);
  const grade = new ShaderMaterial({
    uniforms: {
      tScene: { value: target.texture },
      knee: { value: LOOK.knee },
      vignette: { value: [LOOK.vignette, LOOK.vignetteFrom, LOOK.vignetteTo] },
      uTilt: { value: new Vector3(LENS.tilt.centre, LENS.tilt.band, LENS.tilt.soft) },
      uTiltBlur: { value: new Vector2(0, 1) },
      uStreak: { value: new Vector4(0.5, 0.45, 0, LENS.streak.clear) },
      tFlare: { value: flareTarget.texture },
      uNight: { value: night.tint },
      uFlare: {
        value: FLARE_ON ? tint.multiplyScalar(LENS.flare.strength) : new Color(0, 0, 0),
      },
    },
    defines: { TILT_TAPS: TIER === 'high' ? LENS.tilt.taps.high : LENS.tilt.taps.medium },
    vertexShader: GRADE_VERTEX,
    fragmentShader: GRADE_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });
  return {
    target,
    bloom,
    quad: new FullScreenQuad(grade),
    grade,
    flareTarget,
    flare,
    flareQuad: new FullScreenQuad(flare),
  };
}

function resize(p: Pipeline, gl: WebGLRenderer, size: Vector2): void {
  gl.getDrawingBufferSize(size);
  if (p.target.width === size.x && p.target.height === size.y) return;
  p.target.setSize(size.x, size.y);
  p.bloom.setSize(size.x, size.y);
  p.flareTarget.setSize(Math.max(1, Math.round(size.x / 4)), Math.max(1, Math.round(size.y / 4)));
}

function dispose(p: Pipeline): void {
  p.target.dispose();
  p.bloom.dispose();
  p.quad.dispose();
  p.grade.dispose();
  p.flareTarget.dispose();
  p.flare.dispose();
  p.flareQuad.dispose();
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
 * The lit look, on the tiers that draw it: the scene is drawn into a half-float target, bright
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

  const held = useMemo(
    () => new URLSearchParams(window.location.search).get('lens') === 'tilt',
    [],
  );
  const heldStreak = useMemo(
    () => new URLSearchParams(window.location.search).get('lens') === 'streak',
    [],
  );
  const spot = useMemo(() => new Vector3(), []);
  useFrame(({ gl, scene: s, camera }, delta) => {
    const route = currentRoute();
    const hasItem =
      (route.space === 'projects' && route.project !== null) ||
      (route.space === 'career' && route.stop !== null);
    const want =
      held || lens.force || miniature(route.space, hasItem, clock.playing ? clock.time : -1);
    const step = prefersReducedMotion() ? 1 : Math.min(delta, 0.1) / LENS.tilt.ease;
    lens.tilt = want ? Math.min(1, lens.tilt + step) : Math.max(0, lens.tilt - step);
    const blur = pipeline.grade.uniforms.uTiltBlur!.value as Vector2;
    blur.set(
      LENS.tilt.blur * lens.tilt,
      pipeline.target.height / Math.max(1, pipeline.target.width),
    );
    lens.streak = heldStreak
      ? 1
      : prefersReducedMotion() || route.space !== 'drive'
        ? 0
        : carPose.boost;
    const streak = pipeline.grade.uniforms.uStreak!.value as Vector4;
    spot.set(carPose.x, 0.6, carPose.z).project(camera);
    const inside = spot.z < 1 && Math.abs(spot.x) <= 1 && Math.abs(spot.y) <= 1;
    streak.set(
      inside ? spot.x * 0.5 + 0.5 : 0.5,
      inside ? spot.y * 0.5 + 0.5 : 0.45,
      LENS.streak.reach * lens.streak,
      LENS.streak.clear,
    );
    resize(pipeline, gl, size);
    gl.setRenderTarget(pipeline.target);
    gl.render(s, camera);
    pipeline.bloom.render(gl, pipeline.target, pipeline.target, 0, false);
    if (FLARE_ON) {
      gl.setRenderTarget(pipeline.flareTarget);
      pipeline.flareQuad.render(gl);
    }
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
