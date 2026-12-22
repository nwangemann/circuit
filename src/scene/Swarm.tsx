import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { PALETTE } from '../core/palette.ts';
import { STAGES, SWARM } from '../core/swarm.ts';
import { show } from '../state/overture.ts';
import { glowTexture } from './glowTexture.ts';
import { SWARM_FORMATIONS } from './nameCubes.ts';
import { useShow } from './useShow.ts';

/**
 * Each drone's place at the moment, worked out here from the show's three levels with the same
 * formulas as `dronePosition` and `droneBrightness` in `core/swarm.ts`: the ribbon over the
 * track (`position`), the monogram (`aMono`) and the name (`aName`). `aTurn` is the drone's turn.
 */
const VERTEX = /* glsl */ `
attribute vec3 aMono;
attribute vec3 aName;
attribute float aTurn;
// lift, form and drop levels
uniform vec3 uLevels;
// each stage's span, seconds
uniform vec3 uSpans;
// each stage's flight, seconds
uniform vec3 uFlights;
// the ground's height, the arch's height, the share of the drop that fades
uniform vec3 uShape;
// size in meters, largest size in pixels, half the picture's height in pixels
uniform vec3 uPoint;
varying float vLevel;
varying float vForm;

float flight(float level, float span, float flightTime, float turn) {
  return clamp((level * span - turn * (span - flightTime)) / flightTime, 0.0, 1.0);
}
float ease(float u) { return u * u * (3.0 - 2.0 * u); }

void main() {
  float lit = flight(uLevels.x, uSpans.x, uFlights.x, aTurn);
  float lifted = ease(lit);
  float form = ease(flight(uLevels.y, uSpans.y, uFlights.y, aTurn));
  float dropped = flight(uLevels.z, uSpans.z, uFlights.z, aTurn);
  float fall = dropped * dropped;
  vec3 ground = vec3(position.x, uShape.x, position.z);
  vec3 ribbon = mix(ground, position, lifted);
  vec3 gathered = mix(ribbon, aMono, form);
  vec3 p = mix(gathered, aName, fall);
  p.y += uShape.y * sin(3.14159265 * form) * (1.0 - fall);
  vLevel = lit * (1.0 - ease(clamp((dropped - (1.0 - uShape.z)) / uShape.z, 0.0, 1.0)));
  vForm = form;
  vec4 view = viewMatrix * modelMatrix * vec4(p, 1.0);
  gl_PointSize = vLevel > 0.0 ? min(uPoint.y, uPoint.x * uPoint.z / -view.z) : 0.0;
  gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uCool;
uniform vec3 uWarm;
varying float vLevel;
varying float vForm;
void main() {
  float glow = texture2D(uMap, gl_PointCoord).r;
  gl_FragColor = vec4(mix(uCool, uWarm, vForm) * glow * vLevel, 1.0);
  #include <colorspace_fragment>
}`;

const buffer = new Vector2();

function makeSwarm() {
  const f = SWARM_FORMATIONS;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(f.track, 3));
  geometry.setAttribute('aMono', new BufferAttribute(f.monogram, 3));
  geometry.setAttribute('aName', new BufferAttribute(f.name, 3));
  geometry.setAttribute('aTurn', new BufferAttribute(f.turn, 1));
  const { flight, ground, arch, fade, look } = SWARM;
  const material = new ShaderMaterial({
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
    uniforms: {
      uLevels: { value: new Vector3() },
      uSpans: { value: new Vector3(STAGES.lift.span, STAGES.form.span, STAGES.drop.span) },
      uFlights: { value: new Vector3(flight.lift, flight.form, flight.drop) },
      uShape: { value: new Vector3(ground, arch, fade) },
      uPoint: { value: new Vector3(look.size, look.maxPixels, 360) },
      uMap: { value: glowTexture() },
      uCool: { value: new Color(PALETTE.signCool).multiplyScalar(look.strength) },
      uWarm: { value: new Color(PALETTE.signWarm).multiplyScalar(look.strength) },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
  });
  const points = new Points(geometry, material);
  // Drawn at once, dark, so the scene's compile finds it; the vertex shader moves every point.
  points.frustumCulled = false;
  points.renderOrder = 1;
  return points;
}

/** Writes the show's three levels and the picture's size to the shader. */
function lightSwarm(points: Points, gl: WebGLRenderer): void {
  const u = (points.material as ShaderMaterial).uniforms;
  (u.uLevels!.value as Vector3).set(show.swarm.lift, show.swarm.form, show.swarm.drop);
  (u.uPoint!.value as Vector3).z = gl.getDrawingBufferSize(buffer).y / 2;
}

function disposeSwarm(points: Points): void {
  points.geometry.dispose();
  (points.material as ShaderMaterial).dispose();
}

/**
 * The opening show's swarm: one `Points` mesh, one draw call, a point of light for each cube of
 * the name. It lifts into a ribbon over the track as the pulse passes, streams to the hill as
 * the monogram and drops into the name (`core/swarm.ts`). Every point moves in the vertex
 * shader from the show's levels; here only three uniforms are written each frame. `Overture`
 * mounts it for the show and unmounts it when the show ends, which frees the mesh.
 */
export function Swarm() {
  const gl = useThree((s) => s.gl);
  const points = useMemo(() => makeSwarm(), []);
  useEffect(() => () => disposeSwarm(points), [points]);
  useShow(() => lightSwarm(points, gl));
  return <primitive object={points} />;
}
