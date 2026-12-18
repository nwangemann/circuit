import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferGeometry, Color, Float32BufferAttribute, type Mesh } from 'three';
import { JUMP } from '../core/jump.ts';
import { JUMP_AT, JUMP_RAMP } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { poseAt } from '../core/track.ts';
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

const PAINT_COLOUR = new Color(PALETTE.signCool).multiplyScalar(PAINT.level);

/** The ramp's height `z` metres past the lip (negative before it), or 0 when `flat`. */
function heightAt(z: number, flat: boolean): number {
  if (flat || z < -JUMP.rise || z > JUMP.fall) return 0;
  return JUMP.height * (z <= 0 ? 1 + z / JUMP.rise : 1 - z / JUMP.fall);
}

/** A flat-shaded geometry from corner points, three to a triangle. */
function fromTriangles(points: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Adds a four-sided patch lying on the ramp, facing up. Its `[x, z]` corners go round from +X
 * toward −X by way of larger z.
 */
function patch(points: number[], corners: [number, number][], flat: boolean, above: number): void {
  for (const i of [0, 2, 1, 0, 3, 2]) {
    const [x, z] = corners[i]!;
    points.push(x, heightAt(z, flat) + above, z);
  }
}

/** The wedge: the slope up to the lip, the back, and the two sides. */
function wedgeGeometry(): BufferGeometry {
  const w = JUMP_RAMP.halfWidth;
  const points: number[] = [];
  patch(
    points,
    [
      [w, -JUMP.rise],
      [w, 0],
      [-w, 0],
      [-w, -JUMP.rise],
    ],
    false,
    0,
  );
  patch(
    points,
    [
      [w, 0],
      [w, JUMP.fall],
      [-w, JUMP.fall],
      [-w, 0],
    ],
    false,
    0,
  );
  for (const side of [1, -1]) {
    const x = side * w;
    const a = [x, 0, -JUMP.rise];
    const b = [x, JUMP.height, 0];
    const c = [x, 0, JUMP.fall];
    points.push(...(side > 0 ? [...a, ...b, ...c] : [...a, ...c, ...b]));
  }
  return fromTriangles(points);
}

/** The paint, lying on the slope, or on the flat road when `flat`. */
function paintGeometry(flat: boolean): BufferGeometry {
  const points: number[] = [];
  const half = PAINT.width / 2;
  for (const before of PAINT.at) {
    const ends = -before;
    const tip = ends + PAINT.lead;
    for (const side of [1, -1]) {
      const arm: [number, number][] = [
        [side * half, ends],
        [side * half, ends + PAINT.arm],
        [0, tip + PAINT.arm],
        [0, tip],
      ];
      patch(points, side > 0 ? arm : arm.toReversed(), flat, PAINT.above);
    }
  }
  const w = JUMP_RAMP.halfWidth - PAINT.inset;
  patch(
    points,
    [
      [w, -PAINT.lip],
      [w, 0],
      [-w, 0],
      [-w, -PAINT.lip],
    ],
    flat,
    PAINT.above,
  );
  return fromTriangles(points);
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
 * `JUMP_RAMP`, with three lit arrowheads on its slope and a line along its lip. The car's height
 * over it comes from `core/jump.ts`; this only draws it. Under reduced motion there is no jump
 * and the wedge is not drawn: the same paint lies flat on the road. In the opening show the
 * paint is dark until the pulse round the lap reaches it. With the lit look only. Not solid.
 * Three draw calls at most.
 */
export function Ramp() {
  const pose = useMemo(() => poseAt(JUMP_RAMP.lip, { x: 0, z: 0, heading: 0 }), []);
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
    const lit = !clock.playing || opening.pulse >= JUMP_AT;
    light(slopedMesh.current, lit);
    light(flatMesh.current, lit);
  });

  return (
    <group position={[pose.x, 0, pose.z]} rotation={[0, pose.heading, 0]}>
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
