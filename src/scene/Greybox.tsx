import type { Collider } from '../core/car.ts';
import { GARAGE, SOLIDS } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';

/**
 * Stand-ins until the real models arrive: one grey box per solid thing, at the size of its
 * collider (a circle becomes the square round it), and a roof slab over the garage's three
 * walls, which is open toward the apron. Heights are the real objects' heights from the specs.
 */
/** The garage's roof slab: a little wider than the walls, on top of them. */
const ROOF = { thick: 0.3, over: 0.3 } as const;

const HEIGHT = {
  garage: 6,
  bay: 4,
  // Base to the top of the cabin's roof.
  tower: 12.4,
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
      {SOLIDS.garageWalls.map((c, i) => (
        <GreyBox key={`wall-${i}`} c={c} height={HEIGHT.garage} />
      ))}
      <mesh position={[GARAGE.x, HEIGHT.garage + ROOF.thick / 2, GARAGE.z]}>
        <boxGeometry
          args={[GARAGE.deep + 2 * ROOF.over, ROOF.thick, GARAGE.wide + 2 * ROOF.over]}
        />
        <meshLambertMaterial color={PALETTE.carDark} flatShading />
      </mesh>
      {SOLIDS.bays.map((c, i) => (
        <GreyBox key={`bay-${i}`} c={c} height={HEIGHT.bay} />
      ))}
      <GreyBox c={SOLIDS.tower} height={HEIGHT.tower} />
    </>
  );
}
