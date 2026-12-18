import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry,
  Color,
  type Group,
  type InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import { SIGN_STILL } from '../core/glyphs.ts';
import { GATE, GATE_HALF_SPAN, GATE_OPENING, gateLights, gateSpot } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { currentRoute } from '../state/route.ts';
import { stepWorks, works } from '../state/works.ts';
import { box, mergeParts } from './mergeParts.ts';

const SPOT = gateSpot();

/** The strip of light round the opening, on the lit face: its thickness and brightness. */
const STRIP = { thick: 0.16, level: 0.55 } as const;
/** Seconds the gate takes to rise out of the ground, and its lights to come up with it. */
const RISE = 1.5;
/** The gate's scale while it is away: too small to draw, and still compiled with the scene. */
const AWAY = 1e-4;
/** How far the lit face stands in front of the gate's middle. */
const FACE_Z = GATE.deep / 2;
/**
 * The pulse: a soft band of light that leaves the spiral's middle every `every` seconds and
 * reaches its edge in `travel`; `width` is the band's, as a share of the way out. A cube rests
 * at `rest` of its colour and is at full in the band's middle.
 */
const PULSE = { every: 6, travel: 3.5, width: 0.22, rest: 0.6 } as const;

const WARM = new Color(PALETTE.signWarm);
const TIP = new Color(PALETTE.signCool);
const COOL = new Color(PALETTE.signCool).multiplyScalar(STRIP.level);

/**
 * Every lit box of the gate: where it is, its size, its colour, and how far out of the spiral
 * it is (−1 for the strip, which does not pulse). The spiral's cubes come first.
 */
const LIGHTS: readonly { at: Vector3; size: Vector3; colour: Color; reach: number }[] = (() => {
  const lights = [];
  for (const cell of gateLights()) {
    lights.push({
      at: new Vector3(cell.x, cell.y, FACE_Z + cell.size / 2),
      size: new Vector3(cell.size, cell.size, cell.size),
      // The chain cools toward its small end, to the outline's colour.
      colour: WARM.clone().lerp(TIP, cell.reach ** 2),
      reach: cell.reach,
    });
  }
  const { width, height } = GATE_OPENING;
  const z = FACE_Z + STRIP.thick / 2;
  for (const x of [-width / 2, width / 2]) {
    lights.push({
      at: new Vector3(x, height / 2, z),
      size: new Vector3(STRIP.thick, height, STRIP.thick),
      colour: COOL,
      reach: -1,
    });
  }
  lights.push({
    at: new Vector3(0, height, z),
    size: new Vector3(width + STRIP.thick, STRIP.thick, STRIP.thick),
    colour: COOL,
    reach: -1,
  });
  return lights;
})();

/** How bright a cube is with nothing moving: the name sign's resting level; the strip is as it is. */
function stillLevel(reach: number): number {
  return reach < 0 ? 1 : SIGN_STILL;
}

/** How bright a cube `reach` of the way out is, `t` seconds on. */
function pulseAt(reach: number, t: number): number {
  if (reach < 0) return 1;
  const front = ((t % PULSE.every) / PULSE.travel) * (1 + 2 * PULSE.width) - PULSE.width;
  const near = Math.max(0, 1 - Math.abs(reach - front) / PULSE.width);
  return PULSE.rest + (1 - PULSE.rest) * near * near * (3 - 2 * near);
}

/** The legs and the lintel as one mesh, in the gate's own frame: x across the track, z along it. */
function frameGeometry() {
  const { height, lintel, leg, deep } = GATE;
  const under = height - lintel;
  return mergeParts([
    ...[-1, 1].map((side) =>
      box([leg, under, deep], [side * GATE_HALF_SPAN, under / 2, 0], PALETTE.carDark),
    ),
    box([2 * GATE_HALF_SPAN + leg, lintel, deep], [0, under + lintel / 2, 0], PALETTE.carDark),
  ]);
}

const UNIT = new BoxGeometry(1, 1, 1);
const matrix = new Matrix4();
const upright = new Quaternion();
const colour = new Color();

/**
 * The gate (docs/world.md, "Around the lap"): a dark portal over the track before the start
 * line, crowned with a fractal spiral of lit cubes like the name's, and a thin line of light
 * round the opening. A band of light runs out along the spiral every few seconds; under reduced
 * motion the cubes hold one brightness. Where it stands is `gateSpot` in `core/layout.ts`, and
 * the spiral is `gateLights`. It is not solid. Two draw calls: the frame, and every lit box as
 * one instanced mesh.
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
  const awake = useRef(-1);
  const frame = useMemo(() => frameGeometry(), []);
  useEffect(() => () => frame.dispose(), [frame]);

  useLayoutEffect(() => {
    const mesh = lights.current;
    if (!mesh) return;
    LIGHTS.forEach((l, i) => mesh.setMatrixAt(i, matrix.compose(l.at, upright, l.size)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);

  // Dimmed through the instance colours: the lit look multiplies the material's colour once.
  useFrame(({ clock }, dt) => {
    stepWorks(clock.elapsedTime);
    const goal = currentRoute().space === 'landing' ? 0 : 1;
    const from = level.current;
    const still = prefersReducedMotion();
    const next =
      from < 0 || still
        ? goal
        : Math.min(1, Math.max(0, from + ((goal > from ? 1 : -1) * dt) / RISE));
    if (next !== from) {
      level.current = next;
      // Up quickly, then easing to its full height.
      const up = 1 - (1 - next) ** 3;
      gate.current?.scale.set(next > 0 ? 1 : AWAY, Math.max(AWAY, up), next > 0 ? 1 : AWAY);
    }
    const mesh = lights.current;
    const woken = works.gate !== awake.current;
    awake.current = works.gate;
    if (!mesh || (next === from && !woken && (still || next === 0))) return;
    const t = clock.elapsedTime;
    LIGHTS.forEach((l, i) =>
      mesh.setColorAt(
        i,
        colour
          .copy(l.colour)
          .multiplyScalar(next * works.gate * (still ? stillLevel(l.reach) : pulseAt(l.reach, t))),
      ),
    );
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group ref={gate} position={[SPOT.x, 0, SPOT.z]} rotation={[0, SPOT.facing, 0]} scale={AWAY}>
      <mesh geometry={frame}>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      <instancedMesh ref={lights} args={[UNIT, undefined, LIGHTS.length]}>
        <meshBasicMaterial />
      </instancedMesh>
    </group>
  );
}
