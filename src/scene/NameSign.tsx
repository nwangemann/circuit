import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Color,
  type InstancedMesh,
  Matrix4,
} from 'three';
import { PROFILE } from '../content/resume.ts';
import {
  GLYPH_ROWS,
  SIGN_STILL,
  cubeBrightness,
  letterCentres,
  signCubes,
  signLines,
  sweepAt,
  sweepCentre,
} from '../core/glyphs.ts';
import { SIGN, SIGN_HILL } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { prefersReducedMotion } from '../state/motion.ts';

const LINES = signLines(PROFILE.name);
const CUBES = signCubes(LINES);
const COUNT = CUBES.length / 3;
const CUBE = new BoxGeometry(SIGN.cube, SIGN.cube, SIGN.cube);
const POST = new BoxGeometry(0.25, SIGN.baseY, 0.25);
/** One line's height and the step from one line's base to the next, metres. */
const LINE_HEIGHT = (GLYPH_ROWS - 1) * SIGN.pitch + SIGN.cube;
const LINE_STEP = (GLYPH_ROWS + SIGN.lineGap) * SIGN.pitch;
const HALO = { width: 1.25, height: 2.2, opacity: 0.22, behind: 0.8 } as const;

/** A soft halo behind each line, centred on it; the widest line is the bottom one. */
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

const WARM = new Color(PALETTE.signWarm);
const COOL = new Color(PALETTE.signCool);
const colour = new Color();
const matrix = new Matrix4();

/** A soft round glow, white at the centre and clear at the edge; the material tints it. */
function glowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.45, 'rgba(255, 255, 255, 0.5)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(canvas);
}

/** Sets every cube's colour for a sweep centred at `centre` (null: none), or the still level. */
function paint(mesh: InstancedMesh, centre: number | null, still: boolean): void {
  for (let i = 0; i < COUNT; i++) {
    const sweep = still ? 0 : sweepAt(CUBES[i * 3 + 2]!, centre);
    const brightness = still ? SIGN_STILL : cubeBrightness(sweep);
    colour.copy(WARM).lerp(COOL, sweep).multiplyScalar(brightness);
    mesh.setColorAt(i, colour);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/**
 * The visitor's name in block letters on a hill past the north boundary (`core/glyphs.ts`): one
 * instanced mesh of unlit cubes, a soft halo behind each line, posts and the hill. A band of
 * cooler light sweeps across it every 7 s; under reduced motion it holds still.
 */
export function NameSign() {
  const cubes = useRef<InstancedMesh>(null);
  const posts = useRef<InstancedMesh>(null);
  const glow = useMemo(() => glowTexture(), []);
  const resting = useRef(false);
  useEffect(() => () => glow.dispose(), [glow]);

  useLayoutEffect(() => {
    const mesh = cubes.current;
    if (mesh) {
      for (let i = 0; i < COUNT; i++) {
        mesh.setMatrixAt(i, matrix.makeTranslation(CUBES[i * 3]!, CUBES[i * 3 + 1]!, 0));
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      paint(mesh, null, prefersReducedMotion());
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
    const still = prefersReducedMotion();
    const centre = still ? null : sweepCentre(clock.elapsedTime);
    // Repaint while the sweep is on the sign, and once more when it leaves or motion stops.
    if (centre === null) {
      if (!resting.current) paint(mesh, null, still);
      resting.current = true;
      return;
    }
    resting.current = false;
    paint(mesh, centre, false);
  });

  return (
    <>
      <group position={[SIGN.x, SIGN.baseY, SIGN.z]}>
        <instancedMesh ref={cubes} args={[CUBE, undefined, COUNT]}>
          <meshBasicMaterial fog={false} />
        </instancedMesh>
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
