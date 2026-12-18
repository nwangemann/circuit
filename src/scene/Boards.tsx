import { useEffect, useLayoutEffect, useMemo } from 'react';
import { type BufferGeometry, BoxGeometry, PlaneGeometry } from 'three';
import { SKILLS } from '../content/resume.ts';
import { yearMarkSpots } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { SKILL_BOARDS, boardSkills, skillBoardSpots, type BoardSpot } from '../core/scatter.ts';
import { nearestOnTrack } from '../core/track.ts';
import { LAP_ORDER } from '../state/known.ts';
import { show } from '../state/overture.ts';
import { mergeParts, type Part } from './mergeParts.ts';
import { signAtlas, type SignLabel } from './signTexture.ts';
import { lift } from './dim.ts';
import { useShow } from './useShow.ts';

/** A skill board: a low board on the ground. Metres. */
const SKILL = { width: 3.4, height: 0.8, y: 0.6, depth: 0.1, cell: [612, 144] } as const;
/** How much of a board's panel its lettered face covers. */
const FACE = 0.94;

const SKILL_NAMES = boardSkills(SKILLS, SKILL_BOARDS.max);
const SKILL_SPOTS = skillBoardSpots(SKILL_NAMES.length);

const LABELS: SignLabel[] = SKILL_SPOTS.map((_, i) => ({
  text: SKILL_NAMES[i] ?? '',
  width: SKILL.cell[0],
  height: SKILL.cell[1],
  colour: PALETTE.text,
  background: PALETTE.panel,
}));

/** A point `out` metres along a board's facing from its spot, at height `y`. */
const along = (b: BoardSpot, out: number, y: number): [number, number, number] => [
  b.x + Math.sin(b.facing) * out,
  y,
  b.z + Math.cos(b.facing) * out,
];

/** The boards' panels, as one mesh. */
function frameGeometry(): BufferGeometry {
  return mergeParts(
    SKILL_SPOTS.map((b): Part => ({
      geometry: new BoxGeometry(SKILL.width, SKILL.height, SKILL.depth),
      colour: PALETTE.carDark,
      at: [b.x, SKILL.y, b.z],
      rotation: [0, b.facing, 0],
    })),
  );
}

/** Every lettered face as one mesh. */
function faceGeometry(uvs: ReturnType<typeof signAtlas>['uvs']): BufferGeometry {
  return mergeParts(
    SKILL_SPOTS.map((b, i): Part => {
      const geometry = new PlaneGeometry(SKILL.width * FACE, SKILL.height * FACE);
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
        at: along(b, SKILL.depth / 2 + 0.01, SKILL.y),
        rotation: [0, b.facing, 0],
      };
    }),
  );
}

/** Vertices to a face: two triangles, not indexed. */
const FACE_VERTICES = 6;

/** The year mark nearest each skill board along the lap: in the opening show it comes on with that one. */
const MARKS = yearMarkSpots(LAP_ORDER.map((stop) => stop.start.slice(0, 4)));
const NEAREST_MARK = SKILL_SPOTS.map((s) => {
  const at = nearestOnTrack(s.x, s.z, { index: 0, distance: 0, along: 0 }).along;
  let nearest = 0;
  MARKS.forEach((m, i) => {
    if (Math.abs(m.from - at) < Math.abs(MARKS[nearest]!.from - at)) nearest = i;
  });
  return nearest;
});

/** Brightens each board with the year mark nearest it: in the opening show every one is dark until the pulse passes. */
function light(faces: BufferGeometry): void {
  const colour = faces.getAttribute('color');
  for (let i = 0; i < SKILL_SPOTS.length; i++) {
    const v = lift(show.boards[NEAREST_MARK[i]!] ?? 1);
    for (let k = 0; k < FACE_VERTICES; k++) colour.setXYZ(i * FACE_VERTICES + k, v, v, v);
  }
  colour.needsUpdate = true;
}

/**
 * The skill boards (docs/world.md, "Around the lap"): low boards on the outside of the
 * straights, each with one skill from `SKILLS`. Panels are one mesh and every lettered face
 * another, sharing one label atlas: two draw calls. Where they stand is `core/scatter.ts`.
 * They go when the skills wall replaces them.
 */
export function Boards() {
  const frames = useMemo(() => frameGeometry(), []);
  const atlas = useMemo(() => signAtlas(LABELS, 2048), []);
  const faces = useMemo(() => faceGeometry(atlas.uvs), [atlas]);
  useEffect(
    () => () => {
      frames.dispose();
      faces.dispose();
      atlas.texture.dispose();
    },
    [frames, faces, atlas],
  );
  useLayoutEffect(() => light(faces), [faces]);
  useShow(() => light(faces));

  return (
    <>
      <mesh geometry={frames}>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      <mesh geometry={faces}>
        <meshBasicMaterial map={atlas.texture} vertexColors />
      </mesh>
    </>
  );
}
