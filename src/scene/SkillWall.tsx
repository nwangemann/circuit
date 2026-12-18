import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { SKILLS } from '../content/resume.ts';
import {
  SKILL_WALL,
  SKILL_WALL_COLUMNS,
  SKILL_WALL_HEIGHT,
  skillWallSpot,
} from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { SIGN_TEXT, boardSkills, wallLines } from '../core/signs.ts';
import { box, mergeParts } from './mergeParts.ts';

const SPOT = skillWallSpot();

/**
 * The wall's names: the skills in order, less the groups `SKILL_WALL.leaveOut` names, set in lines
 * (`core/signs.ts`); too long or too many are left off.
 */
const LINES = wallLines(
  boardSkills(
    SKILLS.filter((g) => !(SKILL_WALL.leaveOut as readonly string[]).includes(g.name)),
    Infinity,
  ),
  SKILL_WALL_COLUMNS,
  SKILL_WALL.gap,
  SKILL_WALL.lines,
);

/** Pixels across the texture; the height follows from the wall's own shape. */
const TEXTURE = { width: 2048, height: 1024 } as const;
/** A capital's height as a share of the font size. */
const CAP = 0.72;

/**
 * Draws the names into a canvas the shape of the wall, working in metres: a transparent ground and
 * cream letters, each name from its column on its line, narrowed to its own letters' width when
 * the face runs wider than the nominal advance, so a name is never cut or wrapped.
 */
function drawWall(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE.width;
  canvas.height = TEXTURE.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.setTransform(
      TEXTURE.width / SKILL_WALL.width,
      0,
      0,
      TEXTURE.height / SKILL_WALL_HEIGHT,
      0,
      0,
    );
    const size = SKILL_WALL.letter / CAP;
    ctx.font = `${SIGN_TEXT.weight} ${size}px ${SIGN_TEXT.font}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.signWarm;
    // The unused metres on each side of the last whole column.
    const margin = (SKILL_WALL.width - SKILL_WALL_COLUMNS * SKILL_WALL.advance) / 2;
    LINES.forEach((line, row) => {
      const baseline = row * (SKILL_WALL.letter + SKILL_WALL.lineGap) + SKILL_WALL.letter;
      for (const n of line) {
        const slot = n.letters * SKILL_WALL.advance;
        const squeeze = Math.min(1, slot / ctx.measureText(n.name).width);
        ctx.save();
        ctx.translate(margin + n.column * SKILL_WALL.advance, baseline);
        ctx.scale(squeeze, 1);
        ctx.fillText(n.name, 0, 0);
        ctx.restore();
      }
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** The four thin posts the wall stands on, in the wall's frame: x across, z behind the face. */
const POSTS = [-0.43, -0.14, 0.14, 0.43].map((share) => share * SKILL_WALL.width);

/**
 * The wall of skills (docs/world.md, "Around the lap"): the skills as one poster of 2 m
 * capitals, standing 1.5 m up on four thin dark posts outside the last corner and facing the
 * track. Where it stands and its shape are `SKILL_WALL` and `skillWallSpot` in `core/layout.ts`;
 * the names and their lines are `wallLines` in `core/signs.ts`. One plane with one canvas texture
 * and one merged mesh of posts: two draw calls. It is not solid.
 */
export function SkillWall() {
  const texture = useMemo(() => drawWall(), []);
  const posts = useMemo(
    () =>
      mergeParts(
        POSTS.map((x) =>
          box(
            [SKILL_WALL.post, SKILL_WALL.baseY + 1, SKILL_WALL.post],
            [x, (SKILL_WALL.baseY + 1) / 2, -0.25],
            PALETTE.carDark,
          ),
        ),
      ),
    [],
  );
  useEffect(
    () => () => {
      texture.dispose();
      posts.dispose();
    },
    [texture, posts],
  );

  return (
    <group position={[SPOT.x, 0, SPOT.z]} rotation={[0, SPOT.facing, 0]}>
      <mesh geometry={posts}>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      <mesh position={[0, SKILL_WALL.baseY + SKILL_WALL_HEIGHT / 2, 0]}>
        <planeGeometry args={[SKILL_WALL.width, SKILL_WALL_HEIGHT]} />
        <meshBasicMaterial map={texture} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}
