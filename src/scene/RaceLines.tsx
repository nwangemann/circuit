import { useEffect, useMemo } from 'react';
import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineLoop } from 'three';
import { FAST_LINE, LINES } from '../core/lines.ts';
import { PALETTE } from '../core/palette.ts';
import { TRACK } from '../core/track.ts';

/** The lines float this high, and are drawn over everything, so ramps and the tunnel hide none. */
const ABOVE = 0.15;

/** A closed line round the lap at `offset(i)` metres right of the centre line at each sample. */
function loop(offset: (i: number) => number, colour: string): LineLoop {
  const { count, xz, heading } = TRACK;
  const points = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const o = offset(i);
    points[i * 3] = xz[i * 2]! - Math.cos(heading[i]!) * o;
    points[i * 3 + 1] = ABOVE;
    points[i * 3 + 2] = xz[i * 2 + 1]! + Math.sin(heading[i]!) * o;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  const material = new LineBasicMaterial({ color: colour, depthTest: false, transparent: true });
  const line = new LineLoop(geometry, material);
  line.renderOrder = 10;
  return line;
}

/**
 * The `?lines` debug paint: the AI cars' fast line (yellow) and the middles of the two lanes
 * (cyan), from `core/lines.ts`, drawn over the road. Its own chunk, loaded only with the flag.
 */
export default function RaceLines() {
  const lines = useMemo(
    () => [
      loop((i) => FAST_LINE[i]!, PALETTE.liveryYellow),
      loop(() => LINES.lane, PALETTE.signCool),
      loop(() => -LINES.lane, PALETTE.signCool),
    ],
    [],
  );
  useEffect(
    () => () => {
      for (const line of lines) {
        line.geometry.dispose();
        (line.material as LineBasicMaterial).dispose();
      }
    },
    [lines],
  );
  return (
    <>
      {lines.map((line, i) => (
        <primitive key={i} object={line} />
      ))}
    </>
  );
}
