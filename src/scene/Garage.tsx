import { useEffect, useMemo } from 'react';
import { BoxGeometry, CylinderGeometry } from 'three';
import {
  GARAGE_TURN,
  SCREENS,
  SCREEN_Z,
  TYRES,
  WALL_NAME,
  lightStrips,
  propBoxes,
  screenFrames,
  shellBoxes,
  type BoxPart,
} from '../core/garage.ts';
import { GARAGE } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import type { Route } from '../core/route.ts';
import { opens } from './clickable.ts';
import { mergeParts, type Part } from './mergeParts.ts';

const CAREER: Route = { space: 'career', stop: null };

const toPart = (b: BoxPart): Part => ({
  geometry: new BoxGeometry(...b.size),
  colour: PALETTE[b.colour],
  at: b.at,
});

/** The tyres of every stack, as parts. */
function tyreParts(): Part[] {
  return TYRES.stacks.flatMap(([x, z]) =>
    Array.from({ length: TYRES.perStack }, (_, i): Part => ({
      geometry: new CylinderGeometry(TYRES.radius, TYRES.radius, TYRES.height - 0.04, 14),
      colour: PALETTE.tyre,
      at: [x, TYRES.height * (i + 0.5), z],
    })),
  );
}

/**
 * The garage (docs/world.md, "The garage"): the first view. This is the layout in flat colours:
 * the shell, the screens' frames and the props as one merged mesh, the strips of light as
 * another, the screens as dark panels and the name as a pale block. A click on the shell opens
 * Career. Every number is in `core/garage.ts`.
 */
export function Garage() {
  const shell = useMemo(
    () =>
      mergeParts(
        [...shellBoxes(), ...screenFrames(), ...propBoxes()].map(toPart).concat(tyreParts()),
      ),
    [],
  );
  const strips = useMemo(() => mergeParts(lightStrips().map(toPart)), []);
  useEffect(
    () => () => {
      shell.dispose();
      strips.dispose();
    },
    [shell, strips],
  );

  return (
    <group position={[GARAGE.x, 0, GARAGE.z]} rotation={[0, GARAGE_TURN, 0]}>
      <mesh geometry={shell} {...opens(CAREER)}>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      <mesh geometry={strips}>
        <meshBasicMaterial vertexColors />
      </mesh>
      {SCREENS.map((s) => (
        <mesh key={s.id} position={[s.x, s.y, SCREEN_Z]}>
          <planeGeometry args={[s.width, s.height]} />
          <meshBasicMaterial color={PALETTE.panel} />
        </mesh>
      ))}
      {/* Where the name will stand, as a block. */}
      <mesh position={[0, WALL_NAME.baseY + 1.27, WALL_NAME.z]}>
        <planeGeometry args={[8.5, 2.54]} />
        <meshBasicMaterial color={PALETTE.signWarm} />
      </mesh>
    </group>
  );
}
