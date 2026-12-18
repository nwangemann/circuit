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
import { CAREER_TOWER, towerSlabs } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { LAP_ORDER } from '../state/known.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { currentRoute } from '../state/route.ts';
import { stepWorks, works } from '../state/works.ts';
import { box, mergeParts } from './mergeParts.ts';

const SLABS = towerSlabs(LAP_ORDER.map((stop) => stop.start.slice(0, 4)));

/** How bright the light round a slab's edges is, as a share of `signCool`. */
const STRIP_LEVEL = 0.6;
/** Seconds the tower takes to rise out of the ground, and its lights to come up with it. */
const RISE = 1.5;
/** The tower's scale while it is away: too small to draw, and still compiled with the scene. */
const AWAY = 1e-4;

const WARM = new Color(PALETTE.signWarm).multiplyScalar(SIGN_STILL);
const COOL = new Color(PALETTE.signCool).multiplyScalar(STRIP_LEVEL);

const UP = new Vector3(0, 1, 0);

/** The turn of the slab itself, radians: its face is one of four at right angles to this. */
const turnOf = (i: number): number => CAREER_TOWER.turn * i;

interface Light {
  at: Vector3;
  size: Vector3;
  turn: number;
  colour: Color;
  /** Which slab (and so which role) it belongs to. */
  slab: number;
}

/**
 * Every lit box of the tower, in the tower's frame: the light round each slab's top and bottom
 * edges, and the cubes of each role's year, proud of the face that looks toward the run in.
 */
const LIGHTS: readonly Light[] = (() => {
  const { thick, strip } = CAREER_TOWER;
  const lights: Light[] = [];
  SLABS.forEach((s, i) => {
    const turn = turnOf(i);
    for (const y of [s.baseY + strip / 2, s.baseY + thick - strip / 2]) {
      for (let k = 0; k < 4; k++) {
        const heading = turn + (k * Math.PI) / 2;
        lights.push({
          at: new Vector3((Math.sin(heading) * s.width) / 2, y, (Math.cos(heading) * s.width) / 2),
          size: new Vector3(s.width + strip, strip, strip),
          turn: heading,
          colour: COOL,
          slab: i,
        });
      }
    }
    const out = s.width / 2 + s.cube / 2;
    for (const cell of s.cells) {
      lights.push({
        at: new Vector3(
          Math.cos(s.face) * cell.x + Math.sin(s.face) * out,
          s.baseY + thick / 2 + cell.y,
          -Math.sin(s.face) * cell.x + Math.cos(s.face) * out,
        ),
        size: new Vector3(s.cube, s.cube, s.cube),
        turn: s.face,
        colour: WARM,
        slab: i,
      });
    }
  });
  return lights;
})();

/** The seven dark slabs as one mesh, in the tower's frame. */
function slabGeometry() {
  return mergeParts(
    SLABS.map((s, i) => ({
      ...box(
        [s.width, CAREER_TOWER.thick, s.width],
        [0, s.baseY + CAREER_TOWER.thick / 2, 0],
        PALETTE.carDark,
      ),
      rotation: [0, turnOf(i), 0] as const,
    })),
  );
}

const UNIT = new BoxGeometry(1, 1, 1);
const matrix = new Matrix4();
const turn = new Quaternion();
const colour = new Color();

/**
 * The career tower (docs/world.md, "Around the lap"): seven dark slabs, one per role in lap
 * order from the ground up, each wider and turned a little from the one below, with a line of
 * light round its edges and the role's start year in lit cubes on the face toward the run in.
 * Where it stands and the slabs are `CAREER_TOWER` and `towerSlabs` in `core/layout.ts`. It is
 * solid (one box collider). Two draw calls: the slabs, and every lit box as one instanced mesh.
 *
 * The opening show's camera starts over this corner, so the tower is away while the landing is
 * up: it rises out of the ground over `RISE` seconds as the visitor leaves the landing, and sinks
 * again on the way back, as the gate does. Under reduced motion it is simply there or not.
 */
export function CareerTower() {
  const tower = useRef<Group>(null);
  const lights = useRef<InstancedMesh>(null);
  const level = useRef(-1);
  const awake = useRef(new Float32Array(SLABS.length).fill(-1));
  const slabs = useMemo(() => slabGeometry(), []);
  useEffect(() => () => slabs.dispose(), [slabs]);

  useLayoutEffect(() => {
    const mesh = lights.current;
    if (!mesh) return;
    LIGHTS.forEach((l, i) =>
      mesh.setMatrixAt(i, matrix.compose(l.at, turn.setFromAxisAngle(UP, l.turn), l.size)),
    );
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);

  // Dimmed through the instance colours: the lit look multiplies the material's colour once.
  useFrame(({ clock }, dt) => {
    stepWorks(clock.elapsedTime);
    const goal = currentRoute().space === 'landing' ? 0 : 1;
    const from = level.current;
    const next =
      from < 0 || prefersReducedMotion()
        ? goal
        : Math.min(1, Math.max(0, from + ((goal > from ? 1 : -1) * dt) / RISE));
    let woken = false;
    for (let i = 0; i < SLABS.length; i++) {
      if (works.slabs[i] === awake.current[i]) continue;
      awake.current[i] = works.slabs[i]!;
      woken = true;
    }
    if (next === from && !woken) return;
    if (next !== from) {
      level.current = next;
      // Up quickly, then easing to its full height.
      const up = 1 - (1 - next) ** 3;
      tower.current?.scale.set(next > 0 ? 1 : AWAY, Math.max(AWAY, up), next > 0 ? 1 : AWAY);
    }
    const mesh = lights.current;
    if (!mesh) return;
    LIGHTS.forEach((l, i) =>
      mesh.setColorAt(
        i,
        colour.copy(l.colour).multiplyScalar(level.current * works.slabs[l.slab]!),
      ),
    );
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group ref={tower} position={[CAREER_TOWER.x, 0, CAREER_TOWER.z]} scale={AWAY}>
      <mesh geometry={slabs}>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      <instancedMesh ref={lights} args={[UNIT, undefined, LIGHTS.length]}>
        <meshBasicMaterial />
      </instancedMesh>
    </group>
  );
}
