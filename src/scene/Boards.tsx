import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { BoxGeometry, type BufferGeometry, PlaneGeometry } from 'three';
import { SKILLS } from '../content/resume.ts';
import { PALETTE } from '../core/palette.ts';
import {
  SKILL_BOARDS,
  boardSkills,
  lapBoardSpots,
  skillBoardSpots,
  type BoardSpot,
} from '../core/scatter.ts';
import { LAP_ORDER, stopIndex } from '../state/known.ts';
import { show } from '../state/overture.ts';
import { currentRoute, go, subscribeRoute } from '../state/route.ts';
import { mergeParts, type Part } from './mergeParts.ts';
import { signAtlas, type SignLabel } from './signTexture.ts';
import { lift } from './dim.ts';
import { useShow } from './useShow.ts';

/** A lap board: a panel on two posts. A skill board: a low board on the ground. Metres. */
const LAP = {
  width: 3.6,
  height: 2.35,
  y: 3.1,
  depth: 0.14,
  post: 0.14,
  cell: [384, 250],
} as const;
const SKILL = { width: 3.4, height: 0.8, y: 0.6, depth: 0.1, cell: [612, 144] } as const;
/** How much of a board's panel its lettered face covers. */
const FACE = 0.94;
/** An unlit lap board's face is this bright (of 1). */
const UNLIT = 0.3;
/** A press that moves further than this, in pixels, is a drag, not a click. */
const CLICK_SLOP_PX = 6;

const LAP_SPOTS = lapBoardSpots(LAP_ORDER.length);
const SKILL_NAMES = boardSkills(SKILLS, SKILL_BOARDS.max);
const SKILL_SPOTS = skillBoardSpots(SKILL_NAMES.length, LAP_ORDER.length);

const LABELS: SignLabel[] = [
  ...LAP_ORDER.map((stop, i): SignLabel => ({
    text: String(i + 1),
    sub: [stop.organisation, stop.start.slice(0, 4)],
    width: LAP.cell[0],
    height: LAP.cell[1],
    colour: PALETTE.accent,
    subColour: PALETTE.text,
    background: PALETTE.panel,
  })),
  ...SKILL_SPOTS.map((_, i): SignLabel => ({
    text: SKILL_NAMES[i] ?? '',
    width: SKILL.cell[0],
    height: SKILL.cell[1],
    colour: PALETTE.text,
    background: PALETTE.panel,
  })),
];

/** A point `out` metres along a board's facing from its spot, at height `y`. */
const along = (b: BoardSpot, out: number, y: number): [number, number, number] => [
  b.x + Math.sin(b.facing) * out,
  y,
  b.z + Math.cos(b.facing) * out,
];

/** The boards' panels and posts, as one mesh. */
function frameGeometry(): BufferGeometry {
  const parts: Part[] = [];
  for (const b of LAP_SPOTS) {
    parts.push({
      geometry: new BoxGeometry(LAP.width, LAP.height, LAP.depth),
      colour: PALETTE.carDark,
      at: [b.x, LAP.y, b.z],
      rotation: [0, b.facing, 0],
    });
    for (const side of [-1, 1]) {
      const off = side * (LAP.width / 2 - 0.25);
      parts.push({
        geometry: new BoxGeometry(LAP.post, LAP.y, LAP.post),
        colour: PALETTE.carDark,
        at: [b.x + Math.cos(b.facing) * off, LAP.y / 2, b.z - Math.sin(b.facing) * off],
      });
    }
  }
  for (const b of SKILL_SPOTS) {
    parts.push({
      geometry: new BoxGeometry(SKILL.width, SKILL.height, SKILL.depth),
      colour: PALETTE.carDark,
      at: [b.x, SKILL.y, b.z],
      rotation: [0, b.facing, 0],
    });
  }
  return mergeParts(parts);
}

/** Every lettered face as one mesh: the lap boards first, then the skill boards. */
function faceGeometry(uvs: ReturnType<typeof signAtlas>['uvs']): BufferGeometry {
  const face = (b: BoardSpot, i: number, w: number, h: number, y: number, d: number): Part => {
    const geometry = new PlaneGeometry(w * FACE, h * FACE);
    const cell = uvs[i]!;
    const uv = geometry.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) {
      uv.setXY(
        k,
        cell.u0 + uv.getX(k) * (cell.u1 - cell.u0),
        cell.v0 + uv.getY(k) * (cell.v1 - cell.v0),
      );
    }
    return {
      geometry,
      colour: '#ffffff',
      at: along(b, d / 2 + 0.01, y),
      rotation: [0, b.facing, 0],
    };
  };
  return mergeParts([
    ...LAP_SPOTS.map((b, i) => face(b, i, LAP.width, LAP.height, LAP.y, LAP.depth)),
    ...SKILL_SPOTS.map((b, i) =>
      face(b, LAP_SPOTS.length + i, SKILL.width, SKILL.height, SKILL.y, SKILL.depth),
    ),
  ]);
}

/** Vertices to a face: two triangles, not indexed. */
const FACE_VERTICES = 6;

/** The lap board nearest each skill board: in the opening show it comes on with that one. */
const NEAREST_LAP = SKILL_SPOTS.map((s) => {
  let nearest = 0;
  LAP_SPOTS.forEach((b, i) => {
    const than = LAP_SPOTS[nearest]!;
    if (Math.hypot(b.x - s.x, b.z - s.z) < Math.hypot(than.x - s.x, than.z - s.z)) nearest = i;
  });
  return nearest;
});

/**
 * Brightens the lap boards up to `reached` and dims the rest (all bright when −1). In the
 * opening show every board is dark until the pulse of light passes it.
 */
function light(faces: BufferGeometry, reached: number): void {
  const colour = faces.getAttribute('color');
  const laps = LAP_SPOTS.length;
  for (let i = 0; i < laps + SKILL_SPOTS.length; i++) {
    const lap = i < laps ? i : NEAREST_LAP[i - laps]!;
    const base = i >= laps || reached < 0 || i <= reached ? 1 : UNLIT;
    const v = base * lift(show.boards[lap] ?? 1);
    for (let k = 0; k < FACE_VERTICES; k++) colour.setXYZ(i * FACE_VERTICES + k, v, v, v);
  }
  colour.needsUpdate = true;
}

/** The career stop a face belongs to, from the triangle the pointer hit; −1 for a skill board. */
const stopOf = (e: ThreeEvent<MouseEvent | PointerEvent>): number => {
  const board = Math.floor((e.faceIndex ?? -1) / 2);
  return board >= 0 && board < LAP_SPOTS.length ? board : -1;
};

const onClick = (e: ThreeEvent<MouseEvent>) => {
  const stop = LAP_ORDER[stopOf(e)];
  if (!stop) return;
  e.stopPropagation();
  if (e.delta > CLICK_SLOP_PX) return;
  go({ space: 'career', stop: stop.id });
};
const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
  document.body.style.cursor = stopOf(e) >= 0 ? 'pointer' : '';
};
const onPointerOut = () => {
  document.body.style.cursor = '';
};

/**
 * The boards round the lap (docs/world.md, "Around the lap"). Seven lap boards, one per career
 * stop in lap order (board 1, the first after the start line, is the first role; the last is the current one), each with its number, organisation and start year, lit up to the stop
 * last opened (all of them until one has been); a click on one opens its stop. And skill boards
 * on the outside of the straights, each with one skill from `SKILLS`. Panels and posts are one
 * mesh and every lettered face another, sharing one label atlas: two draw calls. Where they
 * stand is `core/scatter.ts`.
 */
export function Boards() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  const frames = useMemo(() => frameGeometry(), []);
  const atlas = useMemo(() => signAtlas(LABELS, 2048), []);
  const faces = useMemo(() => faceGeometry(atlas.uvs), [atlas]);
  const reached = useRef(-1);
  useEffect(
    () => () => {
      frames.dispose();
      faces.dispose();
      atlas.texture.dispose();
    },
    [frames, faces, atlas],
  );
  useLayoutEffect(() => {
    // The lit boards follow the stop last opened; leaving Career keeps them as they were.
    if (route.space === 'career' && route.stop) reached.current = stopIndex(route.stop);
    light(faces, reached.current);
  }, [faces, route]);
  useShow(() => light(faces, reached.current));

  return (
    <>
      <mesh geometry={frames}>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      <mesh
        geometry={faces}
        onClick={onClick}
        onPointerMove={onPointerMove}
        onPointerOut={onPointerOut}
      >
        <meshBasicMaterial map={atlas.texture} vertexColors />
      </mesh>
    </>
  );
}
