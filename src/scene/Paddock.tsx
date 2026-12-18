import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import {
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  type InstancedMesh,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three';
import { PROJECTS } from '../content/projects.ts';
import { BAY_BOARD, BAY_BOARD_AT, PLINTH, bayBoxes, bayStrips } from '../core/bay.ts';
import { BAY_COUNT, bayPlacement } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import type { Route } from '../core/route.ts';
import { currentFocus, subscribeFocus } from '../state/focus.ts';
import { show } from '../state/overture.ts';
import { opensEach } from './clickable.ts';
import { Diorama } from './dioramas/Diorama.tsx';
import { boxFrom, mergeParts, type Part } from './mergeParts.ts';
import { signAtlas } from './signTexture.ts';
import { lift } from './dim.ts';
import { useShow } from './useShow.ts';

const BAYS = Array.from({ length: BAY_COUNT }, (_, i) => bayPlacement(i));

/** The project each bay opens; a bay with no project opens nothing. */
const ROUTES: readonly (Route | undefined)[] = BAYS.map((_, i) => {
  const project = PROJECTS[i];
  return project ? { space: 'projects', project: project.name } : undefined;
});

/** One bay's shell and plinth, in the bay's own frame. */
function shellGeometry() {
  return mergeParts([
    ...bayBoxes().map(boxFrom),
    {
      geometry: new CylinderGeometry(PLINTH.radius, PLINTH.radius, PLINTH.height, 20),
      colour: PALETTE.floor,
      at: [0, PLINTH.height / 2, 0],
    },
  ]);
}

/** One bay's lights: the strips and the ring round the plinth's top edge. */
function lightGeometry() {
  return mergeParts([
    ...bayStrips().map(boxFrom),
    {
      geometry: new TorusGeometry(PLINTH.ring, PLINTH.tube, 6, 32),
      colour: PALETTE.accent,
      at: [0, PLINTH.height, 0],
      rotation: [Math.PI / 2, 0, 0],
    },
  ]);
}

const turn = new Quaternion();
const angles = new Euler();
const spot = new Vector3();
const unit = new Vector3(1, 1, 1);
const matrix = new Matrix4();
const LIT = new Color('#ffffff');
/** While one project is in focus, the other bays' lights step back to this. */
const DIM = new Color('#8c8c8c');
/** An empty bay's lights are nearly off. */
const DARK = new Color('#1a1d2b');

const bayColour = new Color();

/**
 * Lights each bay: its strips and ring, and the face of its title board. The bay in focus keeps
 * its lights at full and the rest step back (with none in focus all are full); in the opening
 * show each bay comes on at its own moment.
 */
function lightBays(mesh: InstancedMesh | null, boards: BufferGeometry, focus: number): void {
  if (!mesh) return;
  const faces = boards.getAttribute('color');
  const each = faces.count / BAY_COUNT;
  for (let i = 0; i < BAY_COUNT; i++) {
    const on = lift(show.bays[i] ?? 1);
    const lit = focus < 0 || focus === i ? LIT : DIM;
    mesh.setColorAt(i, bayColour.copy(ROUTES[i] ? lit : DARK).multiplyScalar(on));
    // The title boards are pictures: lit at most fully, while the strips may run brighter.
    const face = Math.min(on, 1);
    for (let v = i * each; v < (i + 1) * each; v++) faces.setXYZ(v, face, face, face);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  faces.needsUpdate = true;
}

/** Stands one instance per bay. */
function placeBays(mesh: InstancedMesh): void {
  BAYS.forEach((bay, i) => {
    turn.setFromEuler(angles.set(0, bay.rotationY, 0));
    mesh.setMatrixAt(i, matrix.compose(spot.set(...bay.position), turn, unit));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

/**
 * The paddock (docs/world.md, "The paddock"): six identical open bays in an arc, each with a
 * plinth for its project's model, a ring of light, and the project's title on a board over the
 * front. The shells are one instanced mesh, the lights another, and the six boards one mesh
 * sharing one label atlas: three draw calls, plus each project's small model on its plinth
 * (`dioramas/`). While the car is on the pad, the bay whose slice it is in is in focus and the
 * others' lights step back. A click on a bay opens its project.
 */
export function Paddock() {
  const shells = useRef<InstancedMesh>(null);
  const lights = useRef<InstancedMesh>(null);
  const shell = useMemo(() => shellGeometry(), []);
  const light = useMemo(() => lightGeometry(), []);
  const atlas = useMemo(
    () =>
      signAtlas(
        BAYS.map((_, i) => ({
          text: PROJECTS[i]?.title ?? '',
          width: BAY_BOARD.cell.width,
          height: BAY_BOARD.cell.height,
          colour: PALETTE.text,
          background: PALETTE.carDark,
        })),
        2048,
      ),
    [],
  );
  const boards = useMemo(
    () =>
      mergeParts(
        BAYS.map((bay, i): Part => {
          const geometry = new PlaneGeometry(
            BAY_BOARD.width - 2 * BAY_BOARD.textInset,
            BAY_BOARD.height - 2 * BAY_BOARD.textInset,
          );
          const cell = atlas.uvs[i]!;
          const uv = geometry.getAttribute('uv');
          for (let k = 0; k < uv.count; k++) {
            uv.setXY(
              k,
              cell.u0 + uv.getX(k) * (cell.u1 - cell.u0),
              cell.v0 + uv.getY(k) * (cell.v1 - cell.v0),
            );
          }
          // The board's face, a hair in front of its backing, turned and stood with its bay.
          const [bx, by, bz] = BAY_BOARD_AT;
          const front = bz + BAY_BOARD.depth / 2 + 0.01;
          const sin = Math.sin(bay.rotationY);
          const cos = Math.cos(bay.rotationY);
          return {
            geometry,
            colour: '#ffffff',
            at: [
              bay.position[0] + bx * cos + front * sin,
              by,
              bay.position[2] - bx * sin + front * cos,
            ],
            rotation: [0, bay.rotationY, 0],
          };
        }),
      ),
    [atlas],
  );
  useEffect(
    () => () => {
      shell.dispose();
      light.dispose();
      boards.dispose();
      atlas.texture.dispose();
    },
    [shell, light, boards, atlas],
  );

  useLayoutEffect(() => {
    if (shells.current) placeBays(shells.current);
    const mesh = lights.current;
    if (!mesh) return;
    placeBays(mesh);
  }, []);
  const focus = useSyncExternalStore(subscribeFocus, currentFocus);
  useLayoutEffect(() => lightBays(lights.current, boards, focus), [boards, focus]);
  useShow(() => lightBays(lights.current, boards, currentFocus()));

  return (
    <>
      <instancedMesh ref={shells} args={[shell, undefined, BAY_COUNT]} {...opensEach(ROUTES)}>
        <meshLambertMaterial vertexColors flatShading />
      </instancedMesh>
      <instancedMesh ref={lights} args={[light, undefined, BAY_COUNT]}>
        <meshBasicMaterial vertexColors />
      </instancedMesh>
      <mesh geometry={boards}>
        <meshBasicMaterial map={atlas.texture} vertexColors />
      </mesh>
      {BAYS.map((bay, i) => {
        const project = PROJECTS[i];
        if (!project) return null;
        return (
          <group
            key={project.name}
            position={[bay.position[0], PLINTH.height, bay.position[2]]}
            rotation={[0, bay.rotationY, 0]}
          >
            <Diorama kind={project.diorama} title={project.title} />
          </group>
        );
      })}
    </>
  );
}
