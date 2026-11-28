import type { Collider } from '../core/car.ts';
import type { Route } from '../core/route.ts';
import { opens } from './clickable.ts';
import { SOLIDS } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';

/**
 * A stand-in until the real model arrives: a grey box for the tower, at the size of its collider
 * (a circle becomes the square round it) and the real object's height from the specs.
 * A click or tap on one opens its place.
 */
const HEIGHT = {
  // Base to the top of the cabin's roof.
  tower: 12.4,
} as const;

const CONTACT: Route = { space: 'contact' };
function GreyBox({ c, height, to }: { c: Collider; height: number; to?: Route | undefined }) {
  const w = c.kind === 'box' ? c.halfX * 2 : c.r * 2;
  const d = c.kind === 'box' ? c.halfZ * 2 : c.r * 2;
  return (
    <mesh position={[c.x, height / 2, c.z]} {...opens(to)}>
      <boxGeometry args={[w, height, d]} />
      <meshLambertMaterial color={PALETTE.garageWall} flatShading />
    </mesh>
  );
}

export function Greybox() {
  return (
    <>
      <GreyBox c={SOLIDS.tower} height={HEIGHT.tower} to={CONTACT} />
    </>
  );
}
