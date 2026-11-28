import type { Collider } from '../core/car.ts';
import { SIGN, SOLIDS } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';

/**
 * Stand-ins until the real models arrive: one grey box per solid thing, at the size of its
 * collider (a circle becomes the square round it), and a thin slab where the name sign will be.
 * Heights are the real objects' heights from the specs.
 */
const HEIGHT = {
  garage: 6,
  bay: 4,
  // Base to the top of the cabin's roof.
  tower: 12.4,
  // Five tiers, each 0.9 higher than the last.
  grandstand: 4.5,
  gantryPost: 7,
} as const;

/** The sign's extent: two lines of 7-cube letters with a two-pitch gap, about 48.6 m wide. */
const SIGN_SIZE = {
  width: 48.6,
  height: (7 * 2 + SIGN.lineGap) * SIGN.pitch,
  depth: SIGN.cube,
} as const;

function GreyBox({ c, height }: { c: Collider; height: number }) {
  const w = c.kind === 'box' ? c.halfX * 2 : c.r * 2;
  const d = c.kind === 'box' ? c.halfZ * 2 : c.r * 2;
  return (
    <mesh position={[c.x, height / 2, c.z]}>
      <boxGeometry args={[w, height, d]} />
      <meshLambertMaterial color={PALETTE.garageWall} flatShading />
    </mesh>
  );
}

export function Greybox() {
  return (
    <>
      <GreyBox c={SOLIDS.garage} height={HEIGHT.garage} />
      {SOLIDS.bays.map((c, i) => (
        <GreyBox key={`bay-${i}`} c={c} height={HEIGHT.bay} />
      ))}
      <GreyBox c={SOLIDS.tower} height={HEIGHT.tower} />
      <GreyBox c={SOLIDS.grandstand} height={HEIGHT.grandstand} />
      {SOLIDS.gantryPosts.map((c, i) => (
        <GreyBox key={`post-${i}`} c={c} height={HEIGHT.gantryPost} />
      ))}
      <mesh position={[SIGN.x, SIGN.baseY + SIGN_SIZE.height / 2, SIGN.z]}>
        <boxGeometry args={[SIGN_SIZE.width, SIGN_SIZE.height, SIGN_SIZE.depth]} />
        <meshLambertMaterial color={PALETTE.garageWall} flatShading />
      </mesh>
    </>
  );
}
