import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import {
  AdditiveBlending,
  BoxGeometry,
  type Group,
  type InstancedMesh,
  Matrix4,
  type Mesh,
  type MeshBasicMaterial,
} from 'three';
import { GLYPH_ROWS, letterCentres } from '../core/glyphs.ts';
import { SIGN, SIGN_HILL } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { clock as showClock, show } from '../state/overture.ts';
import { glowTexture } from './glowTexture.ts';
import {
  NAME_CUBE_COUNT,
  NAME_LINES,
  paintNameCubes,
  placeNameCubes,
  sweepNameCubes,
} from './nameCubes.ts';
import { useShow } from './useShow.ts';

const LINES = NAME_LINES;
const COUNT = NAME_CUBE_COUNT;
const CUBE = new BoxGeometry(SIGN.cube, SIGN.cube, SIGN.cube);
const POST = new BoxGeometry(0.25, SIGN.baseY, 0.25);
/** One line's height and the step from one line's base to the next, meters. */
const LINE_HEIGHT = (GLYPH_ROWS - 1) * SIGN.pitch + SIGN.cube;
const LINE_STEP = (GLYPH_ROWS + SIGN.lineGap) * SIGN.pitch;
const HALO = { width: 1.25, height: 2.2, opacity: 0.22, behind: 0.8 } as const;

/** A soft halo behind each line, centered on it; the widest line is the bottom one. */
const HALOS = LINES.map((line, li) => {
  const cols = line.length * 5 + (line.length - 1) * SIGN.letterGap;
  const width = (cols - 1) * SIGN.pitch + SIGN.cube;
  const base = (LINES.length - 1 - li) * LINE_STEP;
  return {
    key: line,
    position: [0, base + LINE_HEIGHT / 2, -HALO.behind] as const,
    scale: [width * HALO.width, LINE_HEIGHT * HALO.height, 1] as const,
  };
});

/** Posts under every second letter of the bottom line, from the ground to the sign's base. */
const POSTS = letterCentres(LINES.at(-1) ?? '').filter((_, k) => k % 2 === 0);

const matrix = new Matrix4();

/**
 * The visitor's name in block letters on a hill past the north boundary (`core/glyphs.ts`): one
 * instanced mesh of unlit cubes, a soft halo behind each line, posts and the hill. A band of
 * cooler light sweeps across it every 7 s; under reduced motion it holds still.
 */
export function NameSign() {
  const cubes = useRef<InstancedMesh>(null);
  const posts = useRef<InstancedMesh>(null);
  const glow = glowTexture();
  const resting = useRef(false);
  const halos = useRef<Group>(null);

  useLayoutEffect(() => {
    const mesh = cubes.current;
    if (mesh) {
      placeNameCubes(mesh);
      paintNameCubes(mesh, null, prefersReducedMotion());
    }
    const legs = posts.current;
    if (legs) {
      POSTS.forEach((x, i) => legs.setMatrixAt(i, matrix.makeTranslation(x, -SIGN.baseY / 2, 0)));
      legs.instanceMatrix.needsUpdate = true;
      legs.computeBoundingSphere();
    }
  }, []);

  useFrame(({ clock }) => {
    const mesh = cubes.current;
    if (!mesh) return;
    // During the opening show the name lights letter by letter; the sweep starts after it.
    if (showClock.playing) {
      paintNameCubes(mesh, null, false, show.name);
      resting.current = false;
    } else sweepNameCubes(mesh, clock.elapsedTime, prefersReducedMotion(), resting);
  });
  useShow(() => {
    for (const halo of halos.current?.children ?? []) {
      ((halo as Mesh).material as MeshBasicMaterial).opacity = HALO.opacity * show.name;
    }
  });

  return (
    <>
      <group position={[SIGN.x, SIGN.baseY, SIGN.z]}>
        <instancedMesh ref={cubes} args={[CUBE, undefined, COUNT]}>
          <meshBasicMaterial fog={false} />
        </instancedMesh>
        <group ref={halos}>
          {HALOS.map((halo) => (
            <mesh key={halo.key} position={halo.position} scale={halo.scale}>
              <planeGeometry />
              <meshBasicMaterial
                map={glow}
                color={PALETTE.signCool}
                transparent
                opacity={HALO.opacity}
                blending={AdditiveBlending}
                depthWrite={false}
                fog={false}
              />
            </mesh>
          ))}
        </group>
        <instancedMesh ref={posts} args={[POST, undefined, POSTS.length]}>
          <meshLambertMaterial color={PALETTE.carDark} />
        </instancedMesh>
      </group>
      <mesh position={[SIGN_HILL.x, 0, SIGN_HILL.z]} scale={SIGN_HILL.size}>
        <sphereGeometry args={[1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshLambertMaterial color={PALETTE.grassDark} flatShading />
      </mesh>
    </>
  );
}
