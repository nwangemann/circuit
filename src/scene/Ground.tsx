import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  CanvasTexture,
  Color,
  type Mesh,
  NearestFilter,
  SRGBColorSpace,
  ShaderMaterial,
} from 'three';
import {
  APRON_ARROW,
  ARROW,
  GANTRY,
  GRID_POSE,
  PAVED,
  PLACE_AREAS,
  TRACK_ARROW_PATH,
} from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import {
  arrowMesh,
  band,
  joined,
  pavedMesh,
  ribbon,
  ringOutlines,
  turnPath,
  type FlatMesh,
} from '../core/ribbon.ts';
import { TRACK, TRACK_HALF_WIDTH, trackLength } from '../core/track.ts';
import { useFrame } from '@react-three/fiber';
import { GRASS_LOOK, ROAD, streaksPerLap } from '../core/look.ts';
import { GRASS_ON, LANDING_ON, LOOK_ON } from '../state/look.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { hasMoved } from '../state/moved.ts';
import { clock, show } from '../state/overture.ts';
import { useShow } from './useShow.ts';
import { toGeometry } from './flatGeometry.ts';
import { grassMaterial } from './grassMaterial.ts';
import { QUALITY_OF } from '../state/tier.ts';

/** The grass, 600 m square, centred on the origin. */
const GRASS_SIZE = 600;
/**
 * The flat layers sit a centimetre or two apart: paved shapes under the track ribbon, both over
 * the grass. Seen from far off that gap is finer than the depth buffer can tell apart, so each
 * layer is also pulled toward the camera in depth (`polygonOffset`), more for the higher one.
 */
const PAVED_Y = 0.015;
const TRACK_Y = 0.02;
const VERGE_OFFSET = -1;
const PAVED_OFFSET = -2;
const TRACK_OFFSET = -4;
/** Paint on the tarmac: edge lines, the start line, the grid slot and the direction arrows. */
const PAINT_Y = 0.03;
const PAINT_OFFSET = -6;

/** The edge lines: 0.2 m wide, 0.3 m in from each edge of the tarmac. */
const EDGE_LINE = { width: 0.2, inset: 0.3 } as const;

/** The start line: a chequered strip across the track, 22 × 2 squares. */
const START_LINE = { across: 11, along: 0.6, squaresAcross: 22, squaresAlong: 2 } as const;

/**
 * The outline of a round place area (the paddock pad, the tower's forecourt): a white line the
 * width of the track's edge lines, the same way in from the area's edge. The garage paints its
 * own floor.
 */
const AREA_LINE = EDGE_LINE;

/** The outlines of the round place areas. */
function areaOutlines(): FlatMesh {
  const rings = PLACE_AREAS.map((a) => a.shape).filter((s) => s.kind === 'circle');
  return ringOutlines(rings, AREA_LINE.inset, AREA_LINE.width, PAINT_Y);
}

/**
 * The grid slot: a white bracket round the front of the car on the grid. A bar across, just
 * ahead of the nose, and a short leg back from each end. Metres, in the car's own frame.
 */
const GRID_SLOT = { across: 2.6, line: 0.15, ahead: 2.1, legs: 1 } as const;

function edgeLines(): FlatMesh {
  const outer = TRACK_HALF_WIDTH - EDGE_LINE.inset;
  const inner = outer - EDGE_LINE.width;
  return joined(band(TRACK, outer, inner, PAINT_Y), band(TRACK, -inner, -outer, PAINT_Y));
}

/** How many pieces the apron arrow's turn is cut into. */
const ARROW_TURN_STEPS = 10;

/** The two direction arrows: the turn on the apron and the one on the main straight. */
function directionArrows(): FlatMesh {
  const { from, ...turn } = APRON_ARROW;
  return joined(
    arrowMesh(turnPath(from, turn, ARROW_TURN_STEPS), ARROW, PAINT_Y),
    arrowMesh(TRACK_ARROW_PATH, ARROW, PAINT_Y),
  );
}

function makeGround() {
  return {
    track: toGeometry(ribbon(TRACK, TRACK_HALF_WIDTH, TRACK_Y)),
    paved: toGeometry(pavedMesh(Object.values(PAVED), PAVED_Y)),
    lines: toGeometry(joined(joined(edgeLines(), directionArrows()), areaOutlines())),
  };
}

/** The chequer as a tiny canvas, one pixel a square, drawn without smoothing. */
function chequer(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = START_LINE.squaresAcross;
  canvas.height = START_LINE.squaresAlong;
  const ctx = canvas.getContext('2d')!;
  for (let x = 0; x < canvas.width; x++) {
    for (let y = 0; y < canvas.height; y++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.kerbWhite : PALETTE.tyre;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A flat strip of paint, `across` × `along`, centred at (x, z) in its parent's frame. */
function Paint({ x, z, across, along }: { x: number; z: number; across: number; along: number }) {
  return (
    <mesh position={[x, PAINT_Y, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[across, along]} />
      <meshLambertMaterial
        color={PALETTE.kerbWhite}
        polygonOffset
        polygonOffsetFactor={PAINT_OFFSET}
        polygonOffsetUnits={PAINT_OFFSET}
      />
    </mesh>
  );
}

/** The start line at the gantry, and the grid slot where the car starts. */
function StartAndGrid() {
  const texture = useMemo(() => chequer(), []);
  useEffect(() => () => texture.dispose(), [texture]);
  const legZ = GRID_SLOT.ahead + GRID_SLOT.line / 2 - GRID_SLOT.legs / 2;
  const legX = GRID_SLOT.across / 2 - GRID_SLOT.line / 2;
  return (
    <>
      <group position={[GANTRY.x, 0, GANTRY.z]} rotation={[0, GANTRY.heading, 0]}>
        <mesh position={[0, PAINT_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[START_LINE.across, START_LINE.along]} />
          <meshLambertMaterial
            map={texture}
            polygonOffset
            polygonOffsetFactor={PAINT_OFFSET}
            polygonOffsetUnits={PAINT_OFFSET}
          />
        </mesh>
      </group>
      <group position={[GRID_POSE.x, 0, GRID_POSE.z]} rotation={[0, GRID_POSE.heading, 0]}>
        <Paint x={0} z={GRID_SLOT.ahead} across={GRID_SLOT.across} along={GRID_SLOT.line} />
        <Paint x={-legX} z={legZ} across={GRID_SLOT.line} along={GRID_SLOT.legs} />
        <Paint x={legX} z={legZ} across={GRID_SLOT.line} along={GRID_SLOT.legs} />
      </group>
    </>
  );
}

/**
 * The pulse of the opening show: a band of light along each edge of the track, pink on the
 * outside and teal on the inside, drawn round the lap behind a bright head. `width` is each
 * band's, metres; `trail` the level the drawn part holds (of the head's `peak`, above 1 so it
 * blooms); `head` how many laps⁻¹ the head's glow falls off over. How long the drawn circuit
 * takes to go out once the pulse is home is `OVERTURE.pulse.fade`.
 */
const PULSE = { width: 0.7, peak: 4, trail: 0.3, head: 28 } as const;

const PULSE_VERTEX = /* glsl */ `
attribute float along;
attribute float side;
varying float vAlong;
varying float vSide;
void main() {
  vAlong = along;
  vSide = side;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const PULSE_FRAGMENT = /* glsl */ `
uniform vec3 uOuter;
uniform vec3 uInner;
uniform vec4 uPulse;
varying float vAlong;
varying float vSide;
void main() {
  float behind = uPulse.x - vAlong;
  if (behind < 0.0) discard;
  float level = uPulse.y * (uPulse.z + exp(-behind * ${PULSE.head}.0));
  gl_FragColor = vec4(mix(uInner, uOuter, vSide) * level, 1.0);
}`;

function makePulse() {
  const outer = TRACK_HALF_WIDTH;
  const geometry = toGeometry(
    joined(
      band(TRACK, outer, outer - PULSE.width, PAINT_Y),
      band(TRACK, -outer + PULSE.width, -outer, PAINT_Y),
    ),
  );
  // Two vertices a sample, band after band: how far round the lap each is, and which band.
  const along = new Float32Array(TRACK.count * 4);
  const side = new Float32Array(TRACK.count * 4);
  for (let i = 0; i < TRACK.count; i++) {
    const at = TRACK.cumulative[i]! / trackLength;
    along.fill(at, i * 2, i * 2 + 2);
    along.fill(at, TRACK.count * 2 + i * 2, TRACK.count * 2 + i * 2 + 2);
  }
  side.fill(1, 0, TRACK.count * 2);
  geometry.setAttribute('along', new BufferAttribute(along, 1));
  geometry.setAttribute('side', new BufferAttribute(side, 1));
  const material = new ShaderMaterial({
    uniforms: {
      uOuter: { value: new Color(PALETTE.liveryAccent) },
      uInner: { value: new Color(PALETTE.livery) },
      // How far round the pulse is, its brightness and the level the drawn part holds.
      uPulse: { value: [0, PULSE.peak, PULSE.trail, 0] },
    },
    vertexShader: PULSE_VERTEX,
    fragmentShader: PULSE_FRAGMENT,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: PAINT_OFFSET - 2,
    polygonOffsetUnits: PAINT_OFFSET - 2,
  });
  return { geometry, material };
}

/** Moves the pulse to where the show (or the answer to Drive on the title card) has it. */
function stepPulse(material: ShaderMaterial, mesh: Mesh | null): void {
  const uniform = material.uniforms.uPulse!.value as number[];
  uniform[0] = show.pulse;
  uniform[1] = PULSE.peak * show.pulseGlow;
  uniform[2] = PULSE.trail * show.pulseHold;
  if (mesh) mesh.visible = show.pulse > 0 && show.pulseGlow > 0;
}

/** The pulse round the track's edges: in the opening show, and while Drive is pointed at. */
function TrackPulse() {
  const pulse = useMemo(() => makePulse(), []);
  const mesh = useRef<Mesh>(null);
  useEffect(
    () => () => {
      pulse.geometry.dispose();
      pulse.material.dispose();
    },
    [pulse],
  );
  useShow(() => stepPulse(pulse.material, mesh.current));
  return <mesh ref={mesh} geometry={pulse.geometry} material={pulse.material} visible={false} />;
}

const LIGHT_VERTEX = /* glsl */ `
attribute vec2 turn;
varying vec2 vTurn;
void main() {
  vTurn = turn;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Where a fragment is between two heads comes from the angle of `vTurn`, which goes round once
// for each streak: unlike a distance round the lap, it has no jump where the lap closes.
const LIGHT_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
// Seconds times streaks passing a second; the tail; the strength.
uniform vec3 uLight;
varying vec2 vTurn;
void main() {
  float behind = 1.0 - fract(atan(vTurn.y, vTurn.x) / 6.28318530718 - uLight.x);
  float floor_ = exp(-1.0 / uLight.y);
  float level = (exp(-behind / uLight.y) - floor_) / (1.0 - floor_);
  // The last two metres or so ahead of a head ramp up to it, so its front edge is soft.
  level = max(level, smoothstep(0.955, 1.0, behind));
  gl_FragColor = vec4(uColour * level * uLight.z, 1.0);
}`;

function makeEdgeLight() {
  const { width, colour, tail } = ROAD.light;
  const middle = TRACK_HALF_WIDTH - EDGE_LINE.inset - EDGE_LINE.width / 2;
  const geometry = toGeometry(
    joined(
      band(TRACK, middle + width / 2, middle - width / 2, PAINT_Y),
      band(TRACK, -middle + width / 2, -middle - width / 2, PAINT_Y),
    ),
  );
  // Two vertices a sample, band after band, as in the pulse.
  const streaks = streaksPerLap(trackLength);
  const turn = new Float32Array(TRACK.count * 8);
  for (let i = 0; i < TRACK.count; i++) {
    const angle = (TRACK.cumulative[i]! / trackLength) * streaks * 2 * Math.PI;
    for (const at of [i * 2, i * 2 + 1, TRACK.count * 2 + i * 2, TRACK.count * 2 + i * 2 + 1]) {
      turn[at * 2] = Math.cos(angle);
      turn[at * 2 + 1] = Math.sin(angle);
    }
  }
  geometry.setAttribute('turn', new BufferAttribute(turn, 2));
  const material = new ShaderMaterial({
    uniforms: {
      uColour: { value: new Color(PALETTE[colour]) },
      uLight: { value: [0, tail, 0] },
    },
    vertexShader: LIGHT_VERTEX,
    fragmentShader: LIGHT_FRAGMENT,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: PAINT_OFFSET - 1,
    polygonOffsetUnits: PAINT_OFFSET - 1,
  });
  return { geometry, material, rate: (ROAD.light.speed * streaks) / trackLength };
}

/** Runs the light on, and brings it up once the visitor has driven and the show is over. */
function stepEdgeLight(material: ShaderMaterial, mesh: Mesh | null, rate: number, dt: number) {
  const uniform = material.uniforms.uLight!.value as number[];
  const on = hasMoved() && !clock.playing;
  const step = dt / ROAD.light.fadeIn;
  const level = Math.min(1, Math.max(0, uniform[2]! / ROAD.light.strength + (on ? step : -step)));
  uniform[2] = ROAD.light.strength * level;
  if (!prefersReducedMotion()) uniform[0] = (uniform[0]! + dt * rate) % 1;
  if (mesh) mesh.visible = level > 0;
}

/**
 * The light along both edge lines (`ROAD.light`): streaks running the way the lap is driven.
 * It lies flat and faces up only, so the wet road's mirror picture leaves it out.
 */
function EdgeLight() {
  const light = useMemo(() => makeEdgeLight(), []);
  const mesh = useRef<Mesh>(null);
  useEffect(
    () => () => {
      light.geometry.dispose();
      light.material.dispose();
    },
    [light],
  );
  useFrame((_, delta) => stepEdgeLight(light.material, mesh.current, light.rate, delta));
  return <mesh ref={mesh} geometry={light.geometry} material={light.material} visible={false} />;
}

/**
 * The darker grass beside the tarmac (`GRASS_LOOK.verge`): a band along each edge of the track,
 * black at the road's edge and clear at its outer one, so the grass's own pattern shows through.
 */
function makeVerge() {
  const { width, y } = GRASS_LOOK.verge;
  const geometry = toGeometry(
    joined(
      band(TRACK, TRACK_HALF_WIDTH + width, TRACK_HALF_WIDTH, y),
      band(TRACK, -TRACK_HALF_WIDTH, -TRACK_HALF_WIDTH - width, y),
    ),
  );
  // Two vertices a sample, band after band: the left band's inner edge is its second vertex,
  // the right band's its first. The fourth number of a colour is how much of it is drawn.
  const colour = new Float32Array(TRACK.count * 16);
  for (let i = 0; i < TRACK.count; i++) {
    colour[(i * 2 + 1) * 4 + 3] = GRASS_LOOK.verge.shade;
    colour[(TRACK.count * 2 + i * 2) * 4 + 3] = GRASS_LOOK.verge.shade;
  }
  geometry.setAttribute('color', new BufferAttribute(colour, 4));
  return geometry;
}

/** The grass of the lit look: patterned and wet, with the darker verge along the track. */
function LitGrass() {
  const material = useMemo(() => grassMaterial(QUALITY_OF.grass === 'dew'), []);
  const verge = useMemo(() => makeVerge(), []);
  useEffect(
    () => () => {
      material.dispose();
      verge.dispose();
    },
    [material, verge],
  );
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={material}>
        <planeGeometry args={[GRASS_SIZE, GRASS_SIZE]} />
      </mesh>
      <mesh geometry={verge}>
        <meshBasicMaterial
          vertexColors
          transparent
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={VERGE_OFFSET}
          polygonOffsetUnits={VERGE_OFFSET}
          userData={{ boosted: true }}
        />
      </mesh>
    </>
  );
}

/**
 * The ground: grass, the tarmac ribbon round the lap, and the paved shapes beside it (the apron,
 * the paddock pad, the tower pad and their links), in flat colours; and the paint on it: white
 * edge lines round the lap, the outline of each round place area and the two direction arrows that show which
 * way the lap is driven as the car leaves the garage (one mesh together), the chequered start
 * line at the gantry and the grid slot. With the lit look the grass is mown in stripes and wet
 * with dew, and a faint light runs along the edge lines the way the lap is driven.
 */
export function Ground() {
  const geometry = useMemo(() => makeGround(), []);
  useEffect(
    () => () => {
      geometry.track.dispose();
      geometry.paved.dispose();
      geometry.lines.dispose();
    },
    [geometry],
  );
  return (
    <>
      {GRASS_ON ? (
        <LitGrass />
      ) : (
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[GRASS_SIZE, GRASS_SIZE]} />
          <meshLambertMaterial color={PALETTE.grass} />
        </mesh>
      )}
      <mesh geometry={geometry.paved}>
        <meshLambertMaterial
          color={PALETTE.tarmac}
          polygonOffset
          polygonOffsetFactor={PAVED_OFFSET}
          polygonOffsetUnits={PAVED_OFFSET}
        />
      </mesh>
      <mesh geometry={geometry.track}>
        <meshLambertMaterial
          color={PALETTE.tarmac}
          polygonOffset
          polygonOffsetFactor={TRACK_OFFSET}
          polygonOffsetUnits={TRACK_OFFSET}
        />
      </mesh>
      <mesh geometry={geometry.lines}>
        <meshLambertMaterial
          color={PALETTE.kerbWhite}
          polygonOffset
          polygonOffsetFactor={PAINT_OFFSET}
          polygonOffsetUnits={PAINT_OFFSET}
        />
      </mesh>
      <StartAndGrid />
      {LANDING_ON && <TrackPulse />}
      {LOOK_ON && <EdgeLight />}
    </>
  );
}
