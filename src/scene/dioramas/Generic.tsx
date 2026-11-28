import { useEffect, useMemo } from 'react';
import { PALETTE } from '../../core/palette.ts';
import { signAtlas } from '../signTexture.ts';
import { GLOW, LIT, box, merge } from './build.ts';
import { Halo } from './Halo.tsx';

const CRATE = merge([
  box([0.5, 0.5, 0.5], [0, 0.25, 0], 'garageWall'),
  box([0.54, 0.05, 0.54], [0, 0.08, 0], 'carDark'),
  box([0.54, 0.05, 0.54], [0, 0.42, 0], 'carDark'),
  box([0.16, 0.02, 0.16], [0, 0.72, 0], 'carDark'),
]);
const GLASS = merge([box([0.12, 0.18, 0.12], [0, 0.61, 0], 'lampOn')]);

/** Any other repository: a lit crate with its initial on the front and a lamp on top. */
export function Generic({ title }: { title: string }) {
  const letter = title.trim().charAt(0).toUpperCase() || '?';
  const label = useMemo(
    () =>
      signAtlas(
        [
          {
            text: letter,
            width: 124,
            height: 124,
            colour: PALETTE.carDark,
            background: PALETTE.garageWall,
          },
        ],
        128,
      ),
    [letter],
  );
  useEffect(() => () => label.texture.dispose(), [label]);
  return (
    <group>
      <mesh geometry={CRATE} material={LIT} />
      <mesh geometry={GLASS} material={GLOW} />
      <Halo size={0.5} opacity={0.4} position={[0, 0.61, 0]} />
      <mesh position={[0, 0.25, 0.26]}>
        <planeGeometry args={[0.3, 0.3]} />
        <meshBasicMaterial map={label.texture} />
      </mesh>
    </group>
  );
}
