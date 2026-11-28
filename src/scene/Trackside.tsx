import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  type InstancedMesh,
  Matrix4,
  SphereGeometry,
} from 'three';
import { GANTRY, GRANDSTAND } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { TYRE_WALL, tyreWall, type Spot } from '../core/scatter.ts';
import { seededRandom } from '../core/sky.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { mergeParts, type Part, type V3 } from './mergeParts.ts';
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
const TYRE = new CylinderGeometry(TYRE_WALL.radius, TYRE_WALL.radius, TYRE_WALL.height, 12);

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

const box = (size: V3, at: V3, colour: string): Part => ({
  geometry: new BoxGeometry(...size),
  colour,
  at,
});

/** The gantry's parts, in its own frame: +Z is the direction of travel, +X the car's left. */
const GANTRY_PARTS = {
  post: [0.5, 9.5, 0.5] as V3,
  span: 6.5,
  beam: [13.5, 1.2, 0.6] as V3,
  beamY: 9.5,
  lampR: 0.18,
  lampXs: [-5, -2.5, 0, 2.5, 5],
  monogram: 1,
} as const;

function gantryFrame() {
  const g = GANTRY_PARTS;
  return mergeParts([
    box(g.post, [g.span, g.post[1] / 2, 0], PALETTE.carDark),
    box(g.post, [-g.span, g.post[1] / 2, 0], PALETTE.carDark),
    box(g.beam, [0, g.beamY, 0], PALETTE.carDark),
  ]);
}

function gantryLamps() {
  const g = GANTRY_PARTS;
  return mergeParts(
    g.lampXs.map((x) => ({
      geometry: new SphereGeometry(g.lampR, 12, 8),
      colour: PALETTE.lampOn,
      at: [x, g.beamY + g.beam[1] / 2 + g.lampR, 0] as V3,
    })),
  );
}

/**
 * The start gantry over the start line (`GANTRY`): two posts and a beam, five lamps along the
 * top, and the monogram on the face the cars drive toward.
 */
function Gantry() {
  const frame = useMemo(() => gantryFrame(), []);
  const lamps = useMemo(() => gantryLamps(), []);
  const g = GANTRY_PARTS;
  return (
    <group position={[GANTRY.x, 0, GANTRY.z]} rotation={[0, GANTRY.heading, 0]}>
      <mesh geometry={frame}>
        <meshLambertMaterial vertexColors />
      </mesh>
      <mesh geometry={lamps}>
        <meshBasicMaterial vertexColors />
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
const HEAD = new SphereGeometry(STAND.crowdR, 8, 6);
const tint = new Color();

/** Moves each spectator to its seat, bobbing by `t` (seconds), or still when `t` is null. */
function seatCrowd(mesh: InstancedMesh, t: number | null): void {
  SEATS.forEach((s, i) => {
    const lift = t === null ? 0 : STAND.bob * Math.max(0, Math.sin(t * s.speed + s.phase));
    mesh.setMatrixAt(i, matrix.makeTranslation(s.x, s.y + lift, s.z));
  });
  mesh.instanceMatrix.needsUpdate = true;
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
  useFrame(({ clock }) => {
    if (crowd.current) seatCrowd(crowd.current, prefersReducedMotion() ? null : clock.elapsedTime);
  });
  return (
    <group position={[GRANDSTAND.x, 0, GRANDSTAND.z]}>
      <mesh geometry={stand}>
        <meshLambertMaterial vertexColors />
      </mesh>
      <instancedMesh ref={crowd} args={[HEAD, undefined, SEATS.length]}>
        <meshLambertMaterial />
      </instancedMesh>
    </group>
  );
}

/**
 * What stands round the circuit (docs/world.md; positions from `core/scatter.ts` and
 * `core/layout.ts`): the tyre wall, the start gantry and the grandstand with its crowd. Everything repeated is instanced.
 */
export function Trackside() {
  return (
    <>
      <TyreWall />
      <Gantry />
      <Grandstand />
    </>
  );
}
