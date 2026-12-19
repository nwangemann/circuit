import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  DoubleSide,
  Euler,
  Quaternion,
  Vector3,
  type InstancedMesh,
  Matrix4,
  PlaneGeometry,
  SphereGeometry,
} from 'three';
import { PROFILE } from '../content/resume.ts';
import { CARDS, cardLit, picture } from '../core/cards.ts';
import { GANTRY, GRANDSTAND } from '../core/layout.ts';
import { initials } from '../core/monogram.ts';
import { TRACK_POINTS } from '../core/track.ts';
import { carPose } from '../state/carPose.ts';
import { lap } from '../state/lap.ts';
import { currentRoute } from '../state/route.ts';
import { TWINKLE, flagWave, flashLevel } from '../core/motion.ts';
import { PALETTE } from '../core/palette.ts';
import { MASTS, TYRE_WALL, mastSpots, treeSpots, tyreWall, type Spot } from '../core/scatter.ts';
import { seededRandom } from '../core/sky.ts';
import { show } from '../state/overture.ts';
import { useShow } from './useShow.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { glowTexture } from './glowTexture.ts';
import { box, mergeParts, type Part, type V3 } from './mergeParts.ts';
import { monogramTexture } from './monogramTexture.ts';

const matrix = new Matrix4();

/** Places one instance at each spot, standing on the ground at height `y`. */
function placeAll(mesh: InstancedMesh | null, spots: readonly Spot[], y: number): void {
  if (!mesh) return;
  spots.forEach((s, i) => mesh.setMatrixAt(i, matrix.makeTranslation(s.x, y, s.z)));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

const TYRES = tyreWall();
const BLACK_TYRES = TYRES.filter((t) => !t.white);
const WHITE_TYRES = TYRES.filter((t) => t.white);
/** Sides of a tyre: still round when the car scrapes the wall (eight read as octagons). */
const TYRE_SIDES = 10;

/**
 * One tyre: a ten-sided cylinder without its bottom cap, which stands on the ground and is never
 * seen. Its index lists the sides, then the top cap, then the bottom cap, so the draw range stops
 * before the last. 30 triangles, from 48 for the twelve-sided, capped one; the wall has about 840
 * tyres.
 */
function tyreGeometry(): CylinderGeometry {
  const g = new CylinderGeometry(TYRE_WALL.radius, TYRE_WALL.radius, TYRE_WALL.height, TYRE_SIDES);
  g.setDrawRange(0, TYRE_SIDES * 6 + TYRE_SIDES * 3);
  return g;
}

const TYRE = tyreGeometry();

/** The tyre wall round the boundary: two instanced meshes, black and white. */
function TyreWall() {
  const black = useRef<InstancedMesh>(null);
  const white = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    placeAll(black.current, BLACK_TYRES, TYRE_WALL.height / 2);
    placeAll(white.current, WHITE_TYRES, TYRE_WALL.height / 2);
  }, []);
  return (
    <>
      <instancedMesh ref={black} args={[TYRE, undefined, BLACK_TYRES.length]}>
        <meshLambertMaterial color={PALETTE.tyre} />
      </instancedMesh>
      <instancedMesh ref={white} args={[TYRE, undefined, WHITE_TYRES.length]}>
        <meshLambertMaterial color={PALETTE.kerbWhite} />
      </instancedMesh>
    </>
  );
}

/** The gantry's parts, in its own frame: +Z is the direction of travel, +X the car's left. */
const GANTRY_PARTS = {
  post: [0.5, 9.5, 0.5] as V3,
  span: 6.5,
  beam: [13.5, 1.2, 0.6] as V3,
  beamY: 9.5,
  lampR: 0.18,
  lampXs: [-5, -2.5, 0, 2.5, 5],
  monogram: 1,
  /** A flag on a staff on top of each post: the staff's height, the flag's length and drop. */
  staff: 1.5,
  flag: [1.5, 0.9] as readonly [number, number],
  flagSegments: 8,
  /**
   * The start lamps: a dark bar hung under the beam, flush with the face the
   * grid sees, and seven red lamps along it.
   */
  lampBar: [7, 0.7, 0.15] as V3,
  lampBarDrop: 0.25,
  startLampR: 0.22,
  startLampXs: [-3, -2, -1, 0, 1, 2, 3],
} as const;

/** The middle of the start lamps' bar, in the gantry's frame. */
function lampBarAt(): V3 {
  const g = GANTRY_PARTS;
  return [
    0,
    g.beamY - g.beam[1] / 2 - g.lampBarDrop - g.lampBar[1] / 2,
    -g.beam[2] / 2 + g.lampBar[2] / 2,
  ];
}

function gantryFrame() {
  const g = GANTRY_PARTS;
  const bar = lampBarAt();
  const hangerY = g.beamY - g.beam[1] / 2 - g.lampBarDrop / 2;
  const hangerX = g.lampBar[0] / 2 - 0.4;
  return mergeParts([
    box(g.lampBar, bar, PALETTE.carDark),
    box([0.12, g.lampBarDrop, 0.12], [hangerX, hangerY, bar[2]], PALETTE.carDark),
    box([0.12, g.lampBarDrop, 0.12], [-hangerX, hangerY, bar[2]], PALETTE.carDark),
    box(g.post, [g.span, g.post[1] / 2, 0], PALETTE.carDark),
    box(g.post, [-g.span, g.post[1] / 2, 0], PALETTE.carDark),
    box(g.beam, [0, g.beamY, 0], PALETTE.carDark),
    box([0.08, g.staff, 0.08], [g.span, g.post[1] + g.staff / 2, 0], PALETTE.carDark),
    box([0.08, g.staff, 0.08], [-g.span, g.post[1] + g.staff / 2, 0], PALETTE.carDark),
  ]);
}

/** A flag: a strip along +X from its staff, in segments so a wave can run along it. */
function flagGeometry() {
  const g = GANTRY_PARTS;
  const geometry = new PlaneGeometry(g.flag[0], g.flag[1], g.flagSegments, 1);
  geometry.translate(g.flag[0] / 2, 0, 0);
  return geometry;
}

function gantryLamps() {
  const g = GANTRY_PARTS;
  const top = g.lampXs.map((x): Part => ({
    geometry: new SphereGeometry(g.lampR, 12, 8),
    colour: PALETTE.lampOn,
    at: [x, g.beamY + g.beam[1] / 2 + g.lampR, 0],
  }));
  const bar = lampBarAt();
  const start = g.startLampXs.map((x): Part => ({
    geometry: new SphereGeometry(g.startLampR, 12, 8),
    colour: PALETTE.brake,
    at: [x, bar[1], bar[2] - g.lampBar[2] / 2],
  }));
  return mergeParts([...top, ...start]);
}

/**
 * Lights the seven start lamps to their levels in the opening show. They are the last seven of
 * the twelve spheres in the lamps' mesh, each with the same number of vertices; `lit` holds the
 * mesh's colours with every lamp on.
 */
function lightStartLamps(lamps: BufferGeometry, lit: Float32Array): void {
  const colours = lamps.getAttribute('color');
  const top = GANTRY_PARTS.lampXs.length;
  const each = colours.count / (top + show.lamps.length);
  for (let k = 0; k < show.lamps.length; k++) {
    const on = START_LAMP_OFF + (1 - START_LAMP_OFF) * show.lamps[k]!;
    const first = (top + k) * each;
    for (let v = first; v < first + each; v++) {
      colours.setXYZ(v, lit[v * 3]! * on, lit[v * 3 + 1]! * on, lit[v * 3 + 2]! * on);
    }
  }
  colours.needsUpdate = true;
}

/** A start lamp that is off still shows this share of its red. */
const START_LAMP_OFF = 0.04;

/** The flags are cloth, not lamps: the lit look leaves their colours as they are. */
const PAINT = { boosted: true } as const;

/**
 * The start gantry over the start line (`GANTRY`): two posts and a beam, five lamps along the
 * top, the monogram on the face the cars drive toward, and a flag waving on a staff on each
 * post (still under reduced motion). Seven red start lamps hang under the beam.
 */
function Gantry() {
  const g = GANTRY_PARTS;
  const frame = useMemo(() => gantryFrame(), []);
  const lamps = useMemo(() => gantryLamps(), []);
  // One flag shape for both staffs, waved in place each frame.
  const flag = useMemo(() => flagGeometry(), []);
  useEffect(() => () => flag.dispose(), [flag]);
  // The opening show lights the seven start lamps one by one.
  const lampColours = useMemo(() => Float32Array.from(lamps.getAttribute('color').array), [lamps]);
  useShow(() => lightStartLamps(lamps, lampColours));
  useFrame(({ clock }) => {
    const still = prefersReducedMotion();
    const position = flag.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      position.setZ(i, flagWave(position.getX(i) / g.flag[0], clock.elapsedTime, still));
    }
    position.needsUpdate = true;
  });
  const flagY = g.post[1] + g.staff - g.flag[1] / 2;
  return (
    <group position={[GANTRY.x, 0, GANTRY.z]} rotation={[0, GANTRY.heading, 0]}>
      <mesh geometry={frame}>
        <meshLambertMaterial vertexColors />
      </mesh>
      <mesh geometry={lamps}>
        <meshBasicMaterial vertexColors />
      </mesh>
      {/* The flags fly outward from their staffs, face-on to the cars coming up the straight. */}
      <mesh geometry={flag} position={[g.span, flagY, 0]}>
        <meshBasicMaterial color={PALETTE.liveryAccent} side={DoubleSide} userData={PAINT} />
      </mesh>
      <mesh geometry={flag} position={[-g.span, flagY, 0]} rotation={[0, Math.PI, 0]}>
        <meshBasicMaterial color={PALETTE.livery} side={DoubleSide} userData={PAINT} />
      </mesh>
      <mesh position={[0, g.beamY, -g.beam[2] / 2 - 0.01]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[g.monogram, g.monogram]} />
        <meshBasicMaterial map={monogramTexture()} />
      </mesh>
    </group>
  );
}

/**
 * The grandstand's parts, from its front edge (the side facing the track, +X) and centre:
 * five tiers each 1.6 deep and 0.9 higher, 40 long, and a roof on four posts.
 */
const STAND = {
  tiers: 5,
  tread: 1.6,
  rise: 0.9,
  length: 40,
  roofY: 7.2,
  roof: 0.25,
  post: 0.3,
  crowdR: 0.22,
  perRow: 80,
  bob: 0.04,
} as const;
const STAND_FRONT = GRANDSTAND.x + (STAND.tiers * STAND.tread) / 2;
const STAND_BACK = STAND_FRONT - STAND.tiers * STAND.tread;

function standGeometry() {
  const tiers = Array.from({ length: STAND.tiers }, (_, k): Part => {
    const front = STAND_FRONT - k * STAND.tread;
    const height = (k + 1) * STAND.rise;
    return box(
      [front - STAND_BACK, height, STAND.length],
      [(front + STAND_BACK) / 2 - GRANDSTAND.x, height / 2, 0],
      PALETTE.garageWall,
    );
  });
  const depth = STAND_FRONT - STAND_BACK;
  const posts = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz): Part =>
      box(
        [STAND.post, STAND.roofY, STAND.post],
        [(sx * (depth - STAND.post)) / 2, STAND.roofY / 2, (sz * (STAND.length - STAND.post)) / 2],
        PALETTE.carDark,
      ),
    ),
  );
  const roof = box(
    [depth + 0.4, STAND.roof, STAND.length + 0.4],
    [0, STAND.roofY + STAND.roof / 2, 0],
    PALETTE.carDark,
  );
  return mergeParts([...tiers, ...posts, roof]);
}

const CROWD_COLOURS = [
  PALETTE.livery,
  PALETTE.liveryAccent,
  PALETTE.helmet,
  PALETTE.kerbWhite,
  PALETTE.kerbRed,
] as const;

/** Each spectator's seat (x, y, z from the stand's centre), colour and phase; seeded. */
function crowdSeats() {
  const random = seededRandom(11);
  return Array.from({ length: STAND.tiers * STAND.perRow }, (_, i) => {
    const k = Math.floor(i / STAND.perRow);
    const j = i % STAND.perRow;
    const spacing = STAND.length / STAND.perRow;
    return {
      x: STAND_FRONT - (k + 0.5) * STAND.tread - GRANDSTAND.x + (random() - 0.5) * 0.5,
      y: (k + 1) * STAND.rise + STAND.crowdR,
      z: -STAND.length / 2 + (j + 0.5) * spacing + (random() - 0.5) * 0.15,
      colour: CROWD_COLOURS[Math.floor(random() * CROWD_COLOURS.length)]!,
      phase: random() * Math.PI * 2,
      speed: 1.5 + random() * 1.5,
    };
  });
}

const SEATS = crowdSeats();
/** A lit card's head is this much larger, across and up, and a little less deep. */
const CARD_SCALE = new Vector3(1.9, 1.9, 1.2);
/**
 * A spectator's head: a twenty-sided ball, from 80 triangles for the old sphere (there are 400
 * heads). Its normals point straight out from the centre, so it shades as round, not faceted.
 */
function headGeometry(): IcosahedronGeometry {
  // Its faces sit inside the sphere through its corners: a tenth larger keeps the old size.
  const g = new IcosahedronGeometry(STAND.crowdR * 1.1, 0);
  const normal = g.getAttribute('normal');
  const position = g.getAttribute('position');
  const out = new Vector3();
  for (let i = 0; i < position.count; i++) {
    out.fromBufferAttribute(position, i).normalize();
    normal.setXYZ(i, out.x, out.y, out.z);
  }
  return g;
}

const HEAD = headGeometry();
const tint = new Color();

/** Moves each spectator to its seat, bobbing by `t` (seconds), or still when `t` is null. */
function seatCrowd(mesh: InstancedMesh, t: number | null, lit?: Uint8Array): void {
  SEATS.forEach((s, i) => {
    const lift = t === null ? 0 : STAND.bob * Math.max(0, Math.sin(t * s.speed + s.phase));
    matrix.makeTranslation(s.x, s.y + lift, s.z);
    // A lit card's head is drawn larger, so the strokes of a letter join up.
    if (lit?.[i]) matrix.scale(CARD_SCALE);
    mesh.setMatrixAt(i, matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
}

/** The spectators who hold up a light. */
const FLASHERS = SEATS.filter((_, i) => i % TWINKLE.every === 3);
const flash = new Color();

/** The lights' places, just above and in front of their holders, all dark to begin with. */
function twinkleGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  const positions = new Float32Array(FLASHERS.length * 3);
  FLASHERS.forEach((s, i) => positions.set([s.x + 0.3, s.y + 0.25, s.z], i * 3));
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(FLASHERS.length * 3), 3));
  return geometry;
}

/** Sets each light's brightness for time `t`: its colour, above 1 at the peak so it blooms. */
function flashCrowd(geometry: BufferGeometry, t: number, still: boolean): void {
  const colour = geometry.getAttribute('color');
  flash.set(PALETTE.kerbWhite);
  FLASHERS.forEach((s, i) => {
    const level = TWINKLE.peak * flashLevel(t, s.phase / (2 * Math.PI), still);
    colour.setXYZ(i, flash.r * level, flash.g * level, flash.b * level);
  });
  colour.needsUpdate = true;
}

/**
 * The crowd's twinkle: small lights that flash here and there in the stand.
 * Dark under reduced motion.
 */
function Twinkle() {
  const geometry = useMemo(() => twinkleGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ clock }) => flashCrowd(geometry, clock.elapsedTime, prefersReducedMotion()));
  return (
    <points geometry={geometry}>
      <pointsMaterial
        map={glowTexture()}
        size={TWINKLE.size}
        vertexColors
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </points>
  );
}

const CARD_DARK = new Color(PALETTE.grassDark);
const CARD_LIT = new Color(PALETTE.signWarm);
const CARD_SEATS = SEATS.map((s) => new Color(s.colour));
const CARD_NAME = initials(PROFILE.name);
const STRAIGHT_X = TRACK_POINTS[1][0];
const STRAIGHT_REACH = 12;
const SHOW_ALL_CARDS = new URLSearchParams(window.location.search).has('cards');
/** The z of each seat column in the world, nominal (the seats' own jitter is ignored). */
const COLUMN_Z = Array.from(
  { length: CARDS.perRow },
  (_, j) => GRANDSTAND.z - STAND.length / 2 + (j + 0.5) * (STAND.length / CARDS.perRow),
);

interface CardState {
  turned: Uint8Array;
  /** Per seat (row × perRow + seat): 1 where a lit card shows. */
  lit: Uint8Array;
  text: string;
  pic: Uint8Array;
  laps: number;
  lapAt: number;
  /** A column is turned when its z is above this. */
  above: number;
  leftAt: number;
  started: boolean;
}

function createCards(): CardState {
  return {
    turned: new Uint8Array(CARDS.perRow),
    lit: new Uint8Array(CARDS.rows * CARDS.perRow),
    text: CARD_NAME,
    pic: picture(CARD_NAME),
    laps: 0,
    lapAt: -Infinity,
    above: Infinity,
    leftAt: -Infinity,
    started: false,
  };
}

/** Turns the cards the car has passed, and recolours only the seats that changed. */
function turnCards(mesh: InstancedMesh, st: CardState, now: number, reduced: boolean): void {
  if (!st.started) {
    st.started = true;
    st.laps = lap.laps;
  }
  if (lap.laps > st.laps) st.lapAt = now;
  st.laps = lap.laps;
  const text = now - st.lapAt < CARDS.lapSeconds ? String(st.laps) : CARD_NAME;
  const textChanged = text !== st.text;
  if (textChanged) {
    st.text = text;
    st.pic = picture(text);
  }
  if (currentRoute().space === 'landing') st.above = Infinity;
  else if (SHOW_ALL_CARDS) st.above = -Infinity;
  else if (Math.abs(carPose.x - STRAIGHT_X) < STRAIGHT_REACH) {
    st.leftAt = now;
    st.above = reduced ? -Infinity : carPose.z - CARDS.lead;
  } else if (now - st.leftAt >= CARDS.hold) st.above = Infinity;
  let touched = false;
  for (let j = 0; j < CARDS.perRow; j++) {
    const turned = COLUMN_Z[j]! > st.above ? 1 : 0;
    if (turned === st.turned[j] && !(turned && textChanged)) continue;
    st.turned[j] = turned;
    touched = true;
    for (let row = 0; row < CARDS.rows; row++) {
      const i = row * CARDS.perRow + j;
      st.lit[i] = turned && cardLit(st.pic, row, j) ? 1 : 0;
      mesh.setColorAt(
        i,
        turned ? (cardLit(st.pic, row, j) ? CARD_LIT : CARD_DARK) : CARD_SEATS[i]!,
      );
    }
  }
  if (touched && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/** The grandstand beside the main straight, facing the track, with its crowd. */
function Grandstand() {
  const stand = useMemo(() => standGeometry(), []);
  const crowd = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = crowd.current;
    if (!mesh) return;
    SEATS.forEach((s, i) => mesh.setColorAt(i, tint.set(s.colour)));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    seatCrowd(mesh, null);
    mesh.computeBoundingSphere();
  }, []);
  const cards = useRef(createCards());
  useFrame(({ clock }) => {
    const mesh = crowd.current;
    if (!mesh) return;
    const reduced = prefersReducedMotion();
    seatCrowd(mesh, reduced ? null : clock.elapsedTime, cards.current.lit);
    turnCards(mesh, cards.current, clock.elapsedTime, reduced);
  });
  return (
    <group position={[GRANDSTAND.x, 0, GRANDSTAND.z]}>
      <mesh geometry={stand}>
        <meshLambertMaterial vertexColors />
      </mesh>
      <instancedMesh ref={crowd} args={[HEAD, undefined, SEATS.length]}>
        <meshLambertMaterial />
      </instancedMesh>
      <Twinkle />
    </group>
  );
}

/** A floodlight mast's parts: pole, a lamp head tilted down toward the track, and its halo. */
const MAST = {
  pole: [0.3, MASTS.height, 0.3] as V3,
  head: [2.4, 1.2, 0.3] as V3,
  tilt: 0.45,
  reach: 0.6,
  halo: 5,
} as const;
const MAST_SPOTS = mastSpots();
const POLE = new BoxGeometry(...MAST.pole);
const LAMP_HEAD = new BoxGeometry(...MAST.head);
const where = new Vector3();
const turn = new Quaternion();
const angles = new Euler(0, 0, 0, 'YXZ');
const unit = new Vector3(1, 1, 1);

/** Where each mast's head is: on top of its pole, leaning a little toward the track. */
function headAt(m: (typeof MAST_SPOTS)[number], out: Vector3): Vector3 {
  return out.set(
    m.x + Math.sin(m.facing) * MAST.reach,
    MASTS.height + MAST.head[1] / 2,
    m.z + Math.cos(m.facing) * MAST.reach,
  );
}

function haloGeometry(): BufferGeometry {
  const xyz = new Float32Array(MAST_SPOTS.length * 3);
  MAST_SPOTS.forEach((m, i) => headAt(m, where).toArray(xyz, i * 3));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(xyz, 3));
  // Each halo's own level, for the opening show; 1 is fully lit.
  g.setAttribute('color', new BufferAttribute(new Float32Array(xyz.length).fill(1), 3));
  return g;
}

/** A lamp that is off still shows this share of its colour, so it reads as a lamp. */
const LAMP_OFF = 0.04;
const lampLevel = new Color();

/** Lights each mast's head and halo to its level in the opening show. */
function lightMasts(heads: InstancedMesh | null, halos: BufferGeometry): void {
  if (!heads) return;
  const haloLevels = halos.getAttribute('color');
  for (let i = 0; i < MAST_SPOTS.length; i++) {
    const on = show.masts[i] ?? 1;
    heads.setColorAt(i, lampLevel.setScalar(LAMP_OFF + (1 - LAMP_OFF) * on));
    haloLevels.setXYZ(i, on, on, on);
  }
  if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  haloLevels.needsUpdate = true;
}

/** Ten floodlight masts round the lap: poles, warm lamp heads and their halos, instanced. */
function Masts() {
  const poles = useRef<InstancedMesh>(null);
  const heads = useRef<InstancedMesh>(null);
  const halos = useMemo(() => haloGeometry(), []);
  const glow = glowTexture();
  useEffect(() => () => halos.dispose(), [halos]);
  useLayoutEffect(() => {
    placeAll(poles.current, MAST_SPOTS, MASTS.height / 2);
    const mesh = heads.current;
    if (!mesh) return;
    MAST_SPOTS.forEach((m, i) => {
      // Yaw to face the track, then pitch the lit face down toward it.
      turn.setFromEuler(angles.set(MAST.tilt, m.facing, 0));
      mesh.setMatrixAt(i, matrix.compose(headAt(m, where), turn, unit));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);
  useShow(() => lightMasts(heads.current, halos));
  return (
    <>
      <instancedMesh ref={poles} args={[POLE, undefined, MAST_SPOTS.length]}>
        <meshLambertMaterial color={PALETTE.carDark} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[LAMP_HEAD, undefined, MAST_SPOTS.length]}>
        <meshBasicMaterial color={PALETTE.signWarm} />
      </instancedMesh>
      <points geometry={halos} renderOrder={1}>
        <pointsMaterial
          map={glow}
          color={PALETTE.signWarm}
          size={MAST.halo}
          vertexColors
          sizeAttenuation
          transparent
          opacity={0.5}
          blending={AdditiveBlending}
          depthWrite={false}
          fog={false}
        />
      </points>
    </>
  );
}

/** A tree: a cone on a short trunk. Sizes are for a tree of scale 1. */
const TREE = { r: 1.6, height: 3.6, trunk: [0.3, 1, 0.3] as V3 } as const;
const TREE_SPOTS = treeSpots();
const CROWN = new ConeGeometry(TREE.r, TREE.height, 7);
const TRUNK = new BoxGeometry(...TREE.trunk);
const size = new Vector3();
const level = new Quaternion();

/** Sixty seeded trees on the grass, in two greens; the car passes through them. */
function Trees() {
  const crowns = useRef<InstancedMesh>(null);
  const trunks = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const top = crowns.current;
    const foot = trunks.current;
    if (!top || !foot) return;
    TREE_SPOTS.forEach((t, i) => {
      size.set(t.scale, t.scale, t.scale);
      where.set(t.x, (TREE.trunk[1] + TREE.height / 2) * t.scale, t.z);
      top.setMatrixAt(i, matrix.compose(where, level, size));
      top.setColorAt(i, tint.set(t.dark ? PALETTE.grassDark : PALETTE.grassLit));
      where.set(t.x, (TREE.trunk[1] / 2) * t.scale, t.z);
      foot.setMatrixAt(i, matrix.compose(where, level, size));
    });
    for (const mesh of [top, foot]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    if (top.instanceColor) top.instanceColor.needsUpdate = true;
  }, []);
  return (
    <>
      <instancedMesh ref={crowns} args={[CROWN, undefined, TREE_SPOTS.length]}>
        <meshLambertMaterial flatShading />
      </instancedMesh>
      <instancedMesh ref={trunks} args={[TRUNK, undefined, TREE_SPOTS.length]}>
        <meshLambertMaterial color={PALETTE.carDark} />
      </instancedMesh>
    </>
  );
}

/**
 * What stands round the circuit (docs/world.md; positions from `core/scatter.ts` and
 * `core/layout.ts`): the tyre wall, the start gantry, the grandstand with its crowd, the floodlight masts and the trees. Everything repeated is instanced.
 */
export function Trackside() {
  return (
    <>
      <TyreWall />
      <Gantry />
      <Grandstand />
      <Masts />
      <Trees />
    </>
  );
}
