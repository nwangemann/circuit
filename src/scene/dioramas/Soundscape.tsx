import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { GLOW, LIT, box, cyl, merge } from './build.ts';
import { modelTime } from './time.ts';

const STAGE = { radius: 0.52, height: 0.08 } as const;
const BAR = { width: 0.052, pitch: 0.082 } as const;
/** The bars' heights from left to right: a phrase that swells, falls and swells again. */
const HEIGHTS = [0.2, 0.42, 0.62, 0.44, 0.74, 0.9, 0.64, 0.78, 0.46, 0.58, 0.24];
/** The wave's middle line, above the stage by a little more than half the tallest bar. */
const LINE_Y = STAGE.height + 0.5;
const POST_X = 0.485;
const barX = (i: number) => (i - (HEIGHTS.length - 1) / 2) * BAR.pitch;

// A round stage inside the plinth's ring of light, and a post at each end of the middle line.
const FRAME = merge([
  cyl(
    STAGE.radius - 0.03,
    STAGE.radius,
    STAGE.height,
    [0, STAGE.height / 2, 0],
    'garageWall',
    undefined,
    20,
  ),
  ...[-1, 1].map((side) => box([0.03, LINE_Y, 0.03], [side * POST_X, LINE_Y / 2, 0], 'textMuted')),
  box([2 * POST_X, 0.014, 0.014], [0, LINE_Y, 0], 'textMuted'),
]);
/** The bars swell in two sets, every other bar, each about the middle line. */
const SETS = [0, 1].map((set) =>
  merge(
    HEIGHTS.flatMap((height, i) =>
      i % 2 === set
        ? [box([BAR.width, height, BAR.width], [barX(i), 0, 0], set ? 'liveryAccent' : 'signWarm')]
        : [],
    ),
  ),
);

/** soundscape: a sound wave as glowing bars of different heights, standing over a small stage. */
export function Soundscape() {
  const sets = useRef<(Group | null)[]>([]);
  useFrame((state) => {
    const t = modelTime(state);
    sets.current.forEach((g, i) => {
      if (g) g.scale.y = 0.88 + 0.12 * Math.sin(t * 1.5 + i * 2);
    });
  });
  return (
    <group>
      <mesh geometry={FRAME} material={LIT} />
      {SETS.map((geometry, i) => (
        <group
          key={i}
          position={[0, LINE_Y, 0]}
          ref={(g) => {
            sets.current[i] = g;
          }}
        >
          <mesh geometry={geometry} material={GLOW} />
        </group>
      ))}
    </group>
  );
}
