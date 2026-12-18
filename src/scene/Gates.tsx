import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry,
  Color,
  type Group,
  type InstancedMesh,
  Matrix4,
  type MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { SIGN_STILL, signCubes, signHeight } from '../core/glyphs.ts';
import {
  SIGN,
  YEAR_GATE,
  YEAR_GATE_HALF_SPAN,
  YEAR_GATE_OPENING,
  yearGateSpots,
} from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { LAP_ORDER } from '../state/known.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { currentRoute } from '../state/route.ts';
import { box, mergeParts } from './mergeParts.ts';
import { signAtlas } from './signTexture.ts';

/** The gate that is built: the last lap's, the current role. */
const STOP = LAP_ORDER.at(-1)!;
const SPOT = yearGateSpots(LAP_ORDER.length).at(-1)!;
const YEAR = [STOP.start.slice(0, 4)];

/** The year's cubes at the name sign's size (`core/glyphs.ts`), and the scale that makes them `year` tall. */
const CUBES = signCubes(YEAR);
const CUBE_COUNT = CUBES.length / 3;
const SCALE = YEAR_GATE.year / signHeight(YEAR);

/** The strip of light round the opening, on the lettered face: its thickness and brightness. */
const STRIP = { thick: 0.16, level: 0.55 } as const;
/** The label's cell in its texture, pixels. */
const LABEL_CELL = [1000, 100] as const;
/** Seconds the gate takes to rise out of the ground, and its lights to come up with it. */
const RISE = 1.5;
/** The gate's scale while it is away: too small to draw, and still compiled with the scene. */
const AWAY = 1e-4;
/** How far the lettered face stands in front of the gate's middle. */
const FACE_Z = YEAR_GATE.deep / 2;

const WARM = new Color(PALETTE.signWarm).multiplyScalar(SIGN_STILL);
const COOL = new Color(PALETTE.signCool).multiplyScalar(STRIP.level);

/** Every lit box of the gate: where it is and its size, then its colour. The cubes come first. */
const LIGHTS: readonly { at: Vector3; size: Vector3; colour: Color }[] = (() => {
  const lights = [];
  const side = SIGN.cube * SCALE;
  for (let i = 0; i < CUBE_COUNT; i++) {
    lights.push({
      at: new Vector3(
        CUBES[i * 3]! * SCALE,
        YEAR_GATE.yearY + CUBES[i * 3 + 1]! * SCALE,
        FACE_Z + side / 2,
      ),
      size: new Vector3(side, side, side),
      colour: WARM,
    });
  }
  const { width, height } = YEAR_GATE_OPENING;
  const z = FACE_Z + STRIP.thick / 2;
  for (const x of [-width / 2, width / 2]) {
    lights.push({
      at: new Vector3(x, height / 2, z),
      size: new Vector3(STRIP.thick, height, STRIP.thick),
      colour: COOL,
    });
  }
  lights.push({
    at: new Vector3(0, height, z),
    size: new Vector3(width + STRIP.thick, STRIP.thick, STRIP.thick),
    colour: COOL,
  });
  return lights;
})();

/** The legs and the lintel as one mesh, in the gate's own frame: x across the track, z along it. */
function frameGeometry() {
  const { height, lintel, leg, deep } = YEAR_GATE;
  const under = height - lintel;
  return mergeParts([
    ...[-1, 1].map((side) =>
      box([leg, under, deep], [side * YEAR_GATE_HALF_SPAN, under / 2, 0], PALETTE.carDark),
    ),
    box([2 * YEAR_GATE_HALF_SPAN + leg, lintel, deep], [0, under + lintel / 2, 0], PALETTE.carDark),
  ]);
}

const UNIT = new BoxGeometry(1, 1, 1);
const matrix = new Matrix4();
const upright = new Quaternion();
const colour = new Color();

/**
 * A year gate (docs/world.md, "Around the lap"): a dark portal over the track with the year a
 * role began across its lintel in lit cubes, as the name sign's, the organisation under it as a
 * label, and a thin line of light round the opening. Only the current role's is built, before
 * the start line; where the gates stand is `yearGateSpots` in `core/layout.ts`. It is not
 * solid. Three draw calls: the frame, every lit box as one instanced mesh, and the label.
 *
 * It stands over the grid slot, where the landing's camera would have a leg across its frame,
 * so it is away while the landing is up: it rises out of the ground over `RISE` seconds as the
 * visitor leaves the landing, and sinks again on the way back. Under reduced motion it is
 * simply there or not.
 */
export function Gates() {
  const gate = useRef<Group>(null);
  const lights = useRef<InstancedMesh>(null);
  const level = useRef(-1);
  const label = useRef<MeshBasicMaterial>(null);
  const frame = useMemo(() => frameGeometry(), []);
  const atlas = useMemo(
    () =>
      signAtlas([
        {
          text: STOP.organisation,
          width: LABEL_CELL[0],
          height: LABEL_CELL[1],
          colour: PALETTE.text,
          background: PALETTE.carDark,
        },
      ]),
    [],
  );
  const face = useMemo(() => {
    const g = new PlaneGeometry(YEAR_GATE.label.width, YEAR_GATE.label.height);
    const cell = atlas.uvs[0]!;
    const uv = g.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) {
      uv.setXY(
        k,
        cell.u0 + uv.getX(k) * (cell.u1 - cell.u0),
        cell.v0 + uv.getY(k) * (cell.v1 - cell.v0),
      );
    }
    return g;
  }, [atlas]);
  useEffect(
    () => () => {
      frame.dispose();
      face.dispose();
      atlas.texture.dispose();
    },
    [frame, face, atlas],
  );

  useLayoutEffect(() => {
    const mesh = lights.current;
    if (!mesh) return;
    LIGHTS.forEach((l, i) => mesh.setMatrixAt(i, matrix.compose(l.at, upright, l.size)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);

  // Dimmed through the instance colours and the label's own colour: the lit look multiplies
  // the lights' material colour once, and a material with a map is left alone.
  useFrame((_, dt) => {
    const goal = currentRoute().space === 'landing' ? 0 : 1;
    const from = level.current;
    const next =
      from < 0 || prefersReducedMotion()
        ? goal
        : Math.min(1, Math.max(0, from + ((goal > from ? 1 : -1) * dt) / RISE));
    if (next === from) return;
    level.current = next;
    // Up quickly, then easing to its full height.
    const up = 1 - (1 - next) ** 3;
    gate.current?.scale.set(next > 0 ? 1 : AWAY, Math.max(AWAY, up), next > 0 ? 1 : AWAY);
    const mesh = lights.current;
    if (mesh) {
      LIGHTS.forEach((l, i) => mesh.setColorAt(i, colour.copy(l.colour).multiplyScalar(next)));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    label.current?.color.setScalar(next);
  });

  return (
    <group ref={gate} position={[SPOT.x, 0, SPOT.z]} rotation={[0, SPOT.facing, 0]} scale={AWAY}>
      <mesh geometry={frame}>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      <instancedMesh ref={lights} args={[UNIT, undefined, LIGHTS.length]}>
        <meshBasicMaterial />
      </instancedMesh>
      <mesh geometry={face} position={[0, YEAR_GATE.labelY, FACE_Z + 0.02]}>
        <meshBasicMaterial ref={label} map={atlas.texture} />
      </mesh>
    </group>
  );
}
