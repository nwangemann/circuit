import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { type BufferGeometry, Color, type Mesh } from 'three';
import { JUMP } from '../core/jump.ts';
import { JUMP_ATS, JUMP_RAMPS } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { poseAt } from '../core/track.ts';
import { arrowheads, fromTriangles, patch } from './roadPaint.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { clock, show as opening } from '../state/overture.ts';

/** The paint on the ramp: three arrowheads pointing the way of the lap, and a line at the lip. */
const PAINT = {
  /** Each arrowhead: how wide, how far its point leads its ends, and how thick its arms are. */
  width: 7,
  lead: 1.1,
  arm: 0.4,
  /** Where each one's ends are, metres before the lip. */
  at: [4.4, 3.0, 1.6],
  /** The lip's line: how deep, and how far in from the ramp's sides. */
  lip: 0.25,
  inset: 0.3,
  /** Above the surface, so the two do not fight. */
  above: 0.02,
  /** How bright the paint is. */
  level: 0.7,
} as const;

/** The paint comes on when the pulse reaches the first ramp. */
const FIRST_AT = Math.min(...JUMP_ATS);

const PAINT_COLOUR = new Color(PALETTE.signCool).multiplyScalar(PAINT.level);

/** The ramp's height `z` metres past the lip (negative before it), or 0 when `flat`. */
function heightAt(z: number, flat: boolean): number {
  if (flat || z < -JUMP.rise || z > JUMP.fall) return 0;
  return JUMP.height * (z <= 0 ? 1 + z / JUMP.rise : 1 - z / JUMP.fall);
}

/** Puts a ramp's points (flat x, y, z, built along +z at the lip) at `ramp`'s place on the lap. */
function placed(points: number[], lip: number): number[] {
  const { x, z, heading } = poseAt(lip, { x: 0, z: 0, heading: 0 });
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  const out: number[] = [];
  for (let i = 0; i < points.length; i += 3) {
    const px = points[i]!;
    const pz = points[i + 2]!;
    out.push(x + px * cos + pz * sin, points[i + 1]!, z - px * sin + pz * cos);
  }
  return out;
}

const slope = (z: number): number => heightAt(z, false);

/** The wedge: the slope up to the lip, the back, and the two sides. */
function wedgeGeometry(): BufferGeometry {
  const all: number[] = [];
  for (const ramp of JUMP_RAMPS) all.push(...placed(wedgePoints(ramp.halfWidth), ramp.lip));
  return fromTriangles(all);
}

function wedgePoints(w: number): number[] {
  const points: number[] = [];
  patch(
    points,
    [
      [w, -JUMP.rise],
      [w, 0],
      [-w, 0],
      [-w, -JUMP.rise],
    ],
    slope,
  );
  patch(
    points,
    [
      [w, 0],
      [w, JUMP.fall],
      [-w, JUMP.fall],
      [-w, 0],
    ],
    slope,
  );
  for (const side of [1, -1]) {
    const x = side * w;
    const a = [x, 0, -JUMP.rise];
    const b = [x, JUMP.height, 0];
    const c = [x, 0, JUMP.fall];
    points.push(...(side > 0 ? [...a, ...b, ...c] : [...a, ...c, ...b]));
  }
  return points;
}

/** The paint, lying on the slope, or on the flat road when `flat`. */
function paintGeometry(flat: boolean): BufferGeometry {
  const all: number[] = [];
  for (const ramp of JUMP_RAMPS) all.push(...placed(paintPoints(flat, ramp.halfWidth), ramp.lip));
  return fromTriangles(all);
}

function paintPoints(flat: boolean, halfWidth: number): number[] {
  const points: number[] = [];
  const y = (z: number): number => heightAt(z, flat) + PAINT.above;
  arrowheads(points, { ...PAINT, at: PAINT.at.map((before) => -before) }, y);
  const w = halfWidth - PAINT.inset;
  patch(
    points,
    [
      [w, -PAINT.lip],
      [w, 0],
      [-w, 0],
      [-w, -PAINT.lip],
    ],
    y,
  );
  return points;
}

function show(mesh: Mesh | null, visible: boolean): void {
  if (mesh) mesh.visible = visible;
}

/**
 * Lights the paint or puts it out, by size and not by `visible`, so its material is compiled
 * with the rest of the scene while it is still out.
 */
function light(mesh: Mesh | null, lit: boolean): void {
  mesh?.scale.setScalar(lit ? 1 : 1e-4);
}

/**
 * The ramp of the jump (docs/world.md, "Around the lap"): a low dark wedge across the road at
 * each of `JUMP_RAMPS`, with three lit arrowheads on its slope and a line along its lip. The car's height
 * over it comes from `core/jump.ts`; this only draws it. Under reduced motion there is no jump
 * and the wedge is not drawn: the same paint lies flat on the road. In the opening show the
 * paint is dark until the pulse round the lap reaches it. With the lit look only. Not solid.
 * Three draw calls at most, however many ramps.
 */
export function Ramp() {
  const wedge = useMemo(() => wedgeGeometry(), []);
  const sloped = useMemo(() => paintGeometry(false), []);
  const flat = useMemo(() => paintGeometry(true), []);
  useEffect(
    () => () => {
      wedge.dispose();
      sloped.dispose();
      flat.dispose();
    },
    [wedge, sloped, flat],
  );
  const wedgeMesh = useRef<Mesh>(null);
  const slopedMesh = useRef<Mesh>(null);
  const flatMesh = useRef<Mesh>(null);

  useFrame(() => {
    const reduced = prefersReducedMotion();
    show(wedgeMesh.current, !reduced);
    show(slopedMesh.current, !reduced);
    show(flatMesh.current, reduced);
    // In the opening show the paint comes on as the pulse round the lap reaches it.
    const lit = !clock.playing || opening.pulse >= FIRST_AT;
    light(slopedMesh.current, lit);
    light(flatMesh.current, lit);
  });

  return (
    <group>
      <mesh ref={wedgeMesh} geometry={wedge}>
        <meshLambertMaterial color={PALETTE.tarmac} />
      </mesh>
      <mesh ref={slopedMesh} geometry={sloped}>
        <meshBasicMaterial color={PAINT_COLOUR} />
      </mesh>
      <mesh ref={flatMesh} geometry={flat} visible={false}>
        <meshBasicMaterial
          color={PAINT_COLOUR}
          polygonOffset
          polygonOffsetFactor={-4}
          polygonOffsetUnits={-4}
        />
      </mesh>
    </group>
  );
}
