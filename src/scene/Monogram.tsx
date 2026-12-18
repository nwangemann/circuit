import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Color, type InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { PROFILE } from '../content/resume.ts';
import { anamorphBars, anamorphFacing, monogramSlats } from '../core/anamorph.ts';
import { SIGN_STILL } from '../core/glyphs.ts';
import { MONOGRAM_WORK, monogramSetup } from '../core/layout.ts';
import { initials } from '../core/monogram.ts';
import { PALETTE } from '../core/palette.ts';
import { stepWorks, works } from '../state/works.ts';

/** How thick a bar is, front to back. */
const THICK = 0.08;

const UNIT = new BoxGeometry(1, 1, 1);
const UP = new Vector3(0, 1, 0);
const WARM = new Color(PALETTE.signWarm).multiplyScalar(SIGN_STILL);
const tint = new Color();
const DARK = new Color(PALETTE.carDark);

/**
 * The anamorphic monogram (docs/world.md, "Around the lap"): the initials cut into upright lit
 * bars and hung over the grass of the north-west corner at different depths, each on a thin
 * dark post. From the top straight they line up into the letters for a moment and then come
 * apart; from anywhere else they are scattered strokes. Where each bar hangs is
 * `anamorphBars` in `core/anamorph.ts`, from the setup in `core/layout.ts`. With the lit look
 * only. Not solid. Two draw calls: the bars, unlit so the look makes them bloom, and the posts.
 */
export function Monogram() {
  const bars = useRef<InstancedMesh>(null);
  const posts = useRef<InstancedMesh>(null);
  const placed = useMemo(() => {
    const setup = monogramSetup();
    return {
      bars: anamorphBars(monogramSlats(initials(PROFILE.name), MONOGRAM_WORK.height), setup),
      facing: anamorphFacing(setup),
    };
  }, []);

  useLayoutEffect(() => {
    const matrix = new Matrix4();
    const turn = new Quaternion().setFromAxisAngle(UP, placed.facing);
    const at = new Vector3();
    const size = new Vector3();
    placed.bars.forEach((bar, i) => {
      bars.current?.setMatrixAt(
        i,
        matrix.compose(at.set(bar.x, bar.y, bar.z), turn, size.set(bar.width, bar.height, THICK)),
      );
      // The post stands behind the bar's middle, from the ground to the bar's top.
      const top = bar.y + bar.height / 2;
      posts.current?.setMatrixAt(
        i,
        matrix.compose(
          at.set(
            bar.x - Math.sin(placed.facing) * (THICK + MONOGRAM_WORK.post) * 0.5,
            top / 2,
            bar.z - Math.cos(placed.facing) * (THICK + MONOGRAM_WORK.post) * 0.5,
          ),
          turn,
          size.set(MONOGRAM_WORK.post, top, MONOGRAM_WORK.post),
        ),
      );
    });
    for (const mesh of [bars.current, posts.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [placed]);

  // Lit by the instance colours, times how awake the work is (`state/works.ts`). A mesh with
  // no colours yet is painted whatever the level: a hot reload makes the mesh anew, and
  // uncoloured it would draw at full white.
  const shown = useRef(-1);
  useFrame(({ clock }) => {
    stepWorks(clock.elapsedTime);
    const mesh = bars.current;
    if (!mesh || (mesh.instanceColor && works.monogram === shown.current)) return;
    shown.current = works.monogram;
    tint.copy(WARM).multiplyScalar(works.monogram);
    for (let i = 0; i < placed.bars.length; i++) mesh.setColorAt(i, tint);
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={bars} args={[UNIT, undefined, placed.bars.length]}>
        <meshBasicMaterial />
      </instancedMesh>
      <instancedMesh ref={posts} args={[UNIT, undefined, placed.bars.length]}>
        <meshLambertMaterial color={DARK} />
      </instancedMesh>
    </>
  );
}
