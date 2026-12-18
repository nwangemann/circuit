import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { YEAR_MARKS, yearMarkSpots, type YearMark } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { poseAt } from '../core/track.ts';
import { LAP_ORDER } from '../state/known.ts';
import { show } from '../state/overture.ts';
import { stepWorks, works } from '../state/works.ts';
import { opens } from './clickable.ts';
import { dimColours, lift } from './dim.ts';
import { PAINT_OFFSET, PAINT_Y } from './roadPaint.ts';
import { useShow } from './useShow.ts';

const MARKS = yearMarkSpots(LAP_ORDER.map((stop) => stop.start.slice(0, 4)));
/** The hit box over a mark is this thin (it is never drawn). */
const HIT_THICK = 0.2;

const pose = { x: 0, z: 0, heading: 0 };

const corner = (mark: YearMark, d: number, across: number): [number, number, number] => {
  poseAt(mark.from + d, pose);
  // The car's right at heading h is (−cos h, sin h).
  return [
    pose.x - Math.cos(pose.heading) * across,
    PAINT_Y,
    pose.z + Math.sin(pose.heading) * across,
  ];
};

/**
 * Every mark as flat quads on the tarmac, the lit colour per vertex. Each cell's corners follow
 * the lap's centre line, so a mark on a bend bends with the road. Returns the geometry and the
 * vertex range of each mark.
 */
function paintGeometry(): { geometry: BufferGeometry; first: number[]; count: number[] } {
  const position: number[] = [];
  const first: number[] = [];
  const count: number[] = [];
  for (const mark of MARKS) {
    first.push(position.length / 3);
    for (const c of mark.cells) {
      // Near-left, near-right, far-right, far-left: counter-clockwise seen from above.
      const q = [
        corner(mark, c.near, c.left),
        corner(mark, c.near, c.right),
        corner(mark, c.far, c.right),
        corner(mark, c.far, c.left),
      ];
      for (const i of [0, 1, 2, 0, 2, 3]) position.push(...q[i]!);
    }
    count.push(position.length / 3 - first[first.length - 1]!);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(new Float32Array(position.length), 3));
  geometry.computeVertexNormals();
  return { geometry, first, count };
}

/** The unlit colour of a mark at full level. */
const LIT = new Color(PALETTE.kerbWhite).multiplyScalar(YEAR_MARKS.level);

/** A thin invisible box over each mark: the click that opens its role. */
function hitGeometry(mark: YearMark): {
  geometry: BoxGeometry;
  x: number;
  z: number;
  heading: number;
} {
  poseAt(mark.from + mark.length / 2, pose);
  return {
    geometry: new BoxGeometry(YEAR_MARKS.across, HIT_THICK, mark.length),
    x: pose.x,
    z: pose.z,
    heading: pose.heading,
  };
}

/**
 * The year marks (docs/world.md, "Around the lap"): each role's start year painted across the
 * road in the lap's direction, one mesh for all seven, so a car reads the career as it drives
 * it. A click on a mark opens its role. In the opening show each lights as the pulse reaches
 * it (`show.boards`). Where they lie is `yearMarkSpots` in `core/layout.ts`.
 */
export function YearMarks() {
  const paint = useMemo(() => paintGeometry(), []);
  const hits = useMemo(() => MARKS.map(hitGeometry), []);
  const lit = useMemo(() => {
    const out = new Float32Array(paint.geometry.getAttribute('position').count * 3);
    for (let v = 0; v < out.length; v += 3) out.set([LIT.r, LIT.g, LIT.b], v);
    return out;
  }, [paint]);
  useEffect(
    () => () => {
      paint.geometry.dispose();
      for (const h of hits) h.geometry.dispose();
    },
    [paint, hits],
  );
  // Each mark is lit by the show's pulse times how awake its role is (`state/works.ts`).
  const awake = useRef(new Float32Array(MARKS.length).fill(-1));
  const paintMark = (i: number) => {
    awake.current[i] = works.marks[i]!;
    dimColours(
      paint.geometry,
      lit,
      lift(show.boards[i] ?? 1) * works.marks[i]!,
      paint.first[i],
      paint.count[i],
    );
  };
  const apply = () => MARKS.forEach((_, i) => paintMark(i));
  useLayoutEffect(() => {
    stepWorks(Number.MIN_VALUE);
    apply();
  });
  useShow(apply);
  useFrame(({ clock }) => {
    stepWorks(clock.elapsedTime);
    MARKS.forEach((_, i) => {
      if (works.marks[i] !== awake.current[i]) paintMark(i);
    });
  });

  return (
    <>
      <mesh geometry={paint.geometry}>
        <meshBasicMaterial
          vertexColors
          polygonOffset
          polygonOffsetFactor={PAINT_OFFSET - 1}
          polygonOffsetUnits={PAINT_OFFSET - 1}
          userData={{ boosted: true }}
        />
      </mesh>
      {hits.map((h, i) => (
        <mesh
          key={MARKS[i]!.year + i}
          geometry={h.geometry}
          position={[h.x, PAINT_Y, h.z]}
          rotation={[0, h.heading, 0]}
          visible={false}
          {...opens({ space: 'career', stop: LAP_ORDER[i]!.id })}
        />
      ))}
    </>
  );
}
