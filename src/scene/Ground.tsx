import { useEffect, useMemo } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  NearestFilter,
  SRGBColorSpace,
} from 'three';
import {
  APRON_ARROW,
  ARROW,
  GANTRY,
  GRID_POSE,
  PAVED,
  PLACE_BOXES,
  TRACK_ARROW_PATH,
} from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import {
  arrowMesh,
  band,
  boxOutlines,
  pavedMesh,
  ribbon,
  turnPath,
  type FlatMesh,
} from '../core/ribbon.ts';
import { TRACK, TRACK_HALF_WIDTH } from '../core/track.ts';

/** The grass, 600 m square, centred on the origin. */
const GRASS_SIZE = 600;
/**
 * The flat layers sit a centimetre or two apart: paved shapes under the track ribbon, both over
 * the grass. Seen from far off that gap is finer than the depth buffer can tell apart, so each
 * layer is also pulled toward the camera in depth (`polygonOffset`), more for the higher one.
 */
const PAVED_Y = 0.015;
const TRACK_Y = 0.02;
const PAVED_OFFSET = -2;
const TRACK_OFFSET = -4;
/** Paint on the tarmac: edge lines, the start line, the grid slot and the direction arrows. */
const PAINT_Y = 0.03;
const PAINT_OFFSET = -6;

/** The edge lines: 0.2 m wide, 0.3 m in from each edge of the tarmac. */
const EDGE_LINE = { width: 0.2, inset: 0.3 } as const;

/** The start line: a chequered strip across the track, 22 × 2 squares. */
const START_LINE = { across: 11, along: 0.6, squaresAcross: 22, squaresAlong: 2 } as const;

/**
 * The painted box at each place: a white outline 0.15 wide, 3 across and 4.4 long along the
 * parked heading, round a car 1.9 × 3.6. Narrower than the parking zone, so the six bay boxes,
 * 5.8 m apart, stand clear of each other.
 */
const PLACE_BOX = { halfAcross: 1.5, halfAlong: 2.2, line: 0.15 } as const;

/**
 * The grid slot: a white bracket round the front of the car on the grid. A bar across, just
 * ahead of the nose, and a short leg back from each end. Metres, in the car's own frame.
 */
const GRID_SLOT = { across: 2.6, line: 0.15, ahead: 2.1, legs: 1 } as const;

function toGeometry(m: FlatMesh): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.positions, 3));
  const normals = new Float32Array(m.positions.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  g.setAttribute('normal', new BufferAttribute(normals, 3));
  g.setIndex(new BufferAttribute(m.indices, 1));
  g.computeBoundingSphere();
  return g;
}

/** Two flat meshes as one, for one draw call. */
function merge(a: FlatMesh, b: FlatMesh): FlatMesh {
  const positions = new Float32Array(a.positions.length + b.positions.length);
  positions.set(a.positions);
  positions.set(b.positions, a.positions.length);
  const indices = new Uint32Array(a.indices.length + b.indices.length);
  indices.set(a.indices);
  const shift = a.positions.length / 3;
  for (let i = 0; i < b.indices.length; i++) indices[a.indices.length + i] = b.indices[i]! + shift;
  return { positions, indices };
}

function edgeLines(): FlatMesh {
  const outer = TRACK_HALF_WIDTH - EDGE_LINE.inset;
  const inner = outer - EDGE_LINE.width;
  return merge(band(TRACK, outer, inner, PAINT_Y), band(TRACK, -inner, -outer, PAINT_Y));
}

/** How many pieces the apron arrow's turn is cut into. */
const ARROW_TURN_STEPS = 10;

/** The two direction arrows: the turn on the apron and the one on the main straight. */
function directionArrows(): FlatMesh {
  const { from, ...turn } = APRON_ARROW;
  return merge(
    arrowMesh(turnPath(from, turn, ARROW_TURN_STEPS), ARROW, PAINT_Y),
    arrowMesh(TRACK_ARROW_PATH, ARROW, PAINT_Y),
  );
}

function makeGround() {
  return {
    track: toGeometry(ribbon(TRACK, TRACK_HALF_WIDTH, TRACK_Y)),
    paved: toGeometry(pavedMesh(Object.values(PAVED), PAVED_Y)),
    lines: toGeometry(
      merge(
        merge(edgeLines(), directionArrows()),
        boxOutlines(
          PLACE_BOXES,
          PLACE_BOX.halfAcross,
          PLACE_BOX.halfAlong,
          PLACE_BOX.line,
          PAINT_Y,
        ),
      ),
    ),
  };
}

/** The chequer as a tiny canvas, one pixel a square, drawn without smoothing. */
function chequer(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = START_LINE.squaresAcross;
  canvas.height = START_LINE.squaresAlong;
  const ctx = canvas.getContext('2d')!;
  for (let x = 0; x < canvas.width; x++) {
    for (let y = 0; y < canvas.height; y++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.kerbWhite : PALETTE.tyre;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A flat strip of paint, `across` × `along`, centred at (x, z) in its parent's frame. */
function Paint({ x, z, across, along }: { x: number; z: number; across: number; along: number }) {
  return (
    <mesh position={[x, PAINT_Y, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[across, along]} />
      <meshLambertMaterial
        color={PALETTE.kerbWhite}
        polygonOffset
        polygonOffsetFactor={PAINT_OFFSET}
        polygonOffsetUnits={PAINT_OFFSET}
      />
    </mesh>
  );
}

/** The start line at the gantry, and the grid slot where the car starts. */
function StartAndGrid() {
  const texture = useMemo(() => chequer(), []);
  useEffect(() => () => texture.dispose(), [texture]);
  const legZ = GRID_SLOT.ahead + GRID_SLOT.line / 2 - GRID_SLOT.legs / 2;
  const legX = GRID_SLOT.across / 2 - GRID_SLOT.line / 2;
  return (
    <>
      <group position={[GANTRY.x, 0, GANTRY.z]} rotation={[0, GANTRY.heading, 0]}>
        <mesh position={[0, PAINT_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[START_LINE.across, START_LINE.along]} />
          <meshLambertMaterial
            map={texture}
            polygonOffset
            polygonOffsetFactor={PAINT_OFFSET}
            polygonOffsetUnits={PAINT_OFFSET}
          />
        </mesh>
      </group>
      <group position={[GRID_POSE.x, 0, GRID_POSE.z]} rotation={[0, GRID_POSE.heading, 0]}>
        <Paint x={0} z={GRID_SLOT.ahead} across={GRID_SLOT.across} along={GRID_SLOT.line} />
        <Paint x={-legX} z={legZ} across={GRID_SLOT.line} along={GRID_SLOT.legs} />
        <Paint x={legX} z={legZ} across={GRID_SLOT.line} along={GRID_SLOT.legs} />
      </group>
    </>
  );
}

/**
 * The ground: grass, the tarmac ribbon round the lap, and the paved shapes beside it (the apron,
 * the paddock pad, the tower pad and their links), in flat colours; and the paint on it: white
 * edge lines round the lap, a box at every place and the two direction arrows that show which
 * way the lap is driven as the car leaves the garage (one mesh together), the chequered start
 * line at the gantry and the grid slot.
 */
export function Ground() {
  const geometry = useMemo(() => makeGround(), []);
  useEffect(
    () => () => {
      geometry.track.dispose();
      geometry.paved.dispose();
      geometry.lines.dispose();
    },
    [geometry],
  );
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[GRASS_SIZE, GRASS_SIZE]} />
        <meshLambertMaterial color={PALETTE.grass} />
      </mesh>
      <mesh geometry={geometry.paved}>
        <meshLambertMaterial
          color={PALETTE.tarmac}
          polygonOffset
          polygonOffsetFactor={PAVED_OFFSET}
          polygonOffsetUnits={PAVED_OFFSET}
        />
      </mesh>
      <mesh geometry={geometry.track}>
        <meshLambertMaterial
          color={PALETTE.tarmac}
          polygonOffset
          polygonOffsetFactor={TRACK_OFFSET}
          polygonOffsetUnits={TRACK_OFFSET}
        />
      </mesh>
      <mesh geometry={geometry.lines}>
        <meshLambertMaterial
          color={PALETTE.kerbWhite}
          polygonOffset
          polygonOffsetFactor={PAINT_OFFSET}
          polygonOffsetUnits={PAINT_OFFSET}
        />
      </mesh>
      <StartAndGrid />
    </>
  );
}
