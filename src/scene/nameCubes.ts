import { Color, type InstancedMesh, Matrix4 } from 'three';
import { PROFILE } from '../content/resume.ts';
import {
  SIGN_STILL,
  cubeBrightness,
  signCubes,
  signLines,
  sweepAt,
  sweepCentre,
} from '../core/glyphs.ts';
import { PALETTE } from '../core/palette.ts';

/**
 * The visitor's name as lit cubes (`core/glyphs.ts`), shared by the sign on the hill and the
 * name on the garage's back wall: the cubes' places, and the sweep of cooler light that crosses
 * them. Sizes are the hill sign's; the garage scales its group down.
 */
export const NAME_LINES = signLines(PROFILE.name);
export const NAME_CUBES = signCubes(NAME_LINES);
export const NAME_CUBE_COUNT = NAME_CUBES.length / 3;

const WARM = new Color(PALETTE.signWarm);
const COOL = new Color(PALETTE.signCool);
const colour = new Color();
const matrix = new Matrix4();

/** Stands every cube of an instanced mesh at its place in the name. */
export function placeNameCubes(mesh: InstancedMesh): void {
  for (let i = 0; i < NAME_CUBE_COUNT; i++) {
    mesh.setMatrixAt(i, matrix.makeTranslation(NAME_CUBES[i * 3]!, NAME_CUBES[i * 3 + 1]!, 0));
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

/** An unlit cube's share of its lit brightness, and how soft the edge of the lit part is. */
const UNLIT = 0.03;
const LIT_EDGE = 0.02;

/**
 * Where each cube comes in reading order, 0 to 1: along the top line, then along the bottom
 * one. The opening show lights the name in this order.
 */
const READING_ORDER = (() => {
  const order = new Float32Array(NAME_CUBE_COUNT);
  let top = 0;
  for (let i = 0; i < NAME_CUBE_COUNT; i++) top = Math.max(top, NAME_CUBES[i * 3 + 1]!);
  const twoLines = NAME_LINES.length > 1;
  for (let i = 0; i < NAME_CUBE_COUNT; i++) {
    const u = NAME_CUBES[i * 3 + 2]!;
    const upper = NAME_CUBES[i * 3 + 1]! > top / 2;
    order[i] = twoLines ? (upper ? u / 2 : 0.5 + u / 2) : u;
  }
  return order;
})();

/**
 * Sets every cube's colour for a sweep centred at `centre` (null: none), or the still level.
 * `lit` is the share of the name that is lit, in reading order (1: all of it), and `level`
 * dims the whole name (1: as it is).
 */
export function paintNameCubes(
  mesh: InstancedMesh,
  centre: number | null,
  still: boolean,
  lit = 1,
  level = 1,
): void {
  for (let i = 0; i < NAME_CUBE_COUNT; i++) {
    const sweep = still ? 0 : sweepAt(NAME_CUBES[i * 3 + 2]!, centre);
    const on = Math.min(1, Math.max(0, (lit * (1 + LIT_EDGE) - READING_ORDER[i]!) / LIT_EDGE));
    const brightness = (still ? SIGN_STILL : cubeBrightness(sweep)) * (UNLIT + (1 - UNLIT) * on);
    colour
      .copy(WARM)
      .lerp(COOL, sweep)
      .multiplyScalar(brightness * level);
    mesh.setColorAt(i, colour);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/**
 * One frame of the sweep: repaints while the band is on the name, and once more when it leaves
 * or motion stops. `resting` is the caller's flag, kept between frames.
 */
export function sweepNameCubes(
  mesh: InstancedMesh,
  time: number,
  still: boolean,
  resting: { current: boolean },
): void {
  const centre = still ? null : sweepCentre(time);
  if (centre === null) {
    if (!resting.current) paintNameCubes(mesh, null, still);
    resting.current = true;
    return;
  }
  resting.current = false;
  paintNameCubes(mesh, centre, false);
}
