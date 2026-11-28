import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  type Group,
  type InstancedMesh,
  Matrix4,
  PlaneGeometry,
  SphereGeometry,
} from 'three';
import { PROJECTS } from '../content/projects.ts';
import { CAREER, PROFILE, SKILLS, formatRange } from '../content/resume.ts';
import {
  GARAGE_TURN,
  HALO,
  LAMPS,
  MONOGRAMS,
  ROOM_LIGHT,
  SCREENS,
  SCREEN_ATLAS,
  SCREEN_Z,
  TABLE,
  TYRES,
  WALL_NAME,
  haloSpots,
  lightStrips,
  propBoxes,
  screenFrames,
  shellBoxes,
} from '../core/garage.ts';
import { GARAGE, SIGN } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import type { Route } from '../core/route.ts';
import { lapChart, screensFor, type ScreenSource } from '../core/screens.ts';
import { VISIT_ORDER, entryRoute } from '../state/known.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { currentRoute, subscribeRoute } from '../state/route.ts';
import { opens } from './clickable.ts';
import { glowTexture } from './glowTexture.ts';
import { boxFrom, mergeParts, type Part } from './mergeParts.ts';
import { monogramTexture } from './monogramTexture.ts';
import { NAME_CUBE_COUNT, paintNameCubes, placeNameCubes, sweepNameCubes } from './nameCubes.ts';
import { createScreenAtlas } from './screenTexture.ts';

/** A click on the garage opens Career where Career opens: at the current role. */
const CAREER_ROUTE: Route = entryRoute('career');

/** Everything the screens may show, from the content. */
const SOURCE: ScreenSource = {
  title: PROFILE.title,
  // In the order of the visit: the current role first.
  stops: VISIT_ORDER.map((s) => ({
    id: s.id,
    role: s.role,
    organisation: s.organisation,
    start: s.start,
    range: formatRange(s),
  })),
  span: formatRange({ start: CAREER[0]?.start ?? '2000-01', end: CAREER.at(-1)?.end ?? null }),
  skills: SKILLS.flatMap((g) => g.skills),
  projects: PROJECTS,
};

/** How often the skills screen moves on, milliseconds. */
const SKILLS_EVERY_MS = 2000;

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

/** The five screens as one geometry, each plane's texture coordinates set to its atlas cell. */
function screenGeometry() {
  return mergeParts(
    SCREENS.map((s): Part => {
      const geometry = new PlaneGeometry(s.width, s.height);
      const [x, y, w, h] = s.atlas;
      const uv = geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(
          i,
          (x + uv.getX(i) * w) / SCREEN_ATLAS.width,
          1 - (y + (1 - uv.getY(i)) * h) / SCREEN_ATLAS.height,
        );
      }
      return { geometry, colour: '#ffffff', at: [s.x, s.y, SCREEN_Z] };
    }),
  );
}

const NAME_CUBE = new BoxGeometry(SIGN.cube, SIGN.cube, SIGN.cube);
const NAME_SCALE = WALL_NAME.pitch / SIGN.pitch;

/** The name on the back wall: the hill sign's cubes, scaled down, with the same sweep. */
function WallName() {
  const cubes = useRef<InstancedMesh>(null);
  const resting = useRef(false);
  useLayoutEffect(() => {
    const mesh = cubes.current;
    if (!mesh) return;
    placeNameCubes(mesh);
    paintNameCubes(mesh, null, prefersReducedMotion());
  }, []);
  useFrame(({ clock }) => {
    const mesh = cubes.current;
    if (mesh) sweepNameCubes(mesh, clock.elapsedTime, prefersReducedMotion(), resting);
  });
  return (
    <group position={[0, WALL_NAME.baseY, WALL_NAME.z]} scale={NAME_SCALE}>
      <instancedMesh ref={cubes} args={[NAME_CUBE, undefined, NAME_CUBE_COUNT]}>
        <meshBasicMaterial />
      </instancedMesh>
    </group>
  );
}

const LAMP = new SphereGeometry(LAMPS.radius, 14, 10);
const LAMP_HALO = new PlaneGeometry(LAMPS.halo, LAMPS.halo);
const LAMP_ON = new Color(PALETTE.lampOn);
const LAMP_OFF = new Color(PALETTE.lampOff);
const BLACK = new Color('#000000');
const matrix = new Matrix4();

/** The seven start lamps on the fascia: the first `lit` are on, each with a halo. */
function StartLamps({ lit, glow }: { lit: number; glow: ReturnType<typeof glowTexture> }) {
  const lamps = useRef<InstancedMesh>(null);
  const halos = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const a = lamps.current;
    const b = halos.current;
    if (!a || !b) return;
    LAMPS.x.forEach((x, i) => {
      a.setMatrixAt(i, matrix.makeTranslation(x, LAMPS.y, LAMPS.z));
      b.setMatrixAt(i, matrix.makeTranslation(x, LAMPS.y, LAMPS.z + LAMPS.radius + 0.02));
      a.setColorAt(i, i < lit ? LAMP_ON : LAMP_OFF);
      // An additive halo in black adds nothing: that is an unlit lamp.
      b.setColorAt(i, i < lit ? LAMP_ON : BLACK);
    });
    a.instanceMatrix.needsUpdate = true;
    b.instanceMatrix.needsUpdate = true;
    if (a.instanceColor) a.instanceColor.needsUpdate = true;
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
    a.computeBoundingSphere();
    b.computeBoundingSphere();
  }, [lit]);
  return (
    <>
      <instancedMesh ref={lamps} args={[LAMP, undefined, LAMPS.count]}>
        <meshBasicMaterial />
      </instancedMesh>
      <instancedMesh ref={halos} args={[LAMP_HALO, undefined, LAMPS.count]} renderOrder={1}>
        <meshBasicMaterial
          map={glow}
          transparent
          opacity={0.7}
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </instancedMesh>
    </>
  );
}

/** The monogram at both ends of the fascia's outer face and flat on the floor, as one mesh. */
function monogramGeometry() {
  const { fascia, floor } = MONOGRAMS;
  return mergeParts([
    ...[-fascia.x, fascia.x].map((x): Part => ({
      geometry: new PlaneGeometry(fascia.size, fascia.size),
      colour: '#ffffff',
      at: [x, fascia.y, fascia.z],
    })),
    {
      geometry: new PlaneGeometry(floor.size, floor.size),
      colour: '#ffffff',
      at: [floor.x, floor.y, floor.z],
      // Flat on the floor, its top toward the back wall, so it reads from the opening.
      rotation: [-Math.PI / 2, 0, 0],
    },
  ]);
}

/** The circuit's outline as a flat loop `TABLE.outline.across` metres wide, centred. */
function outlineGeometry() {
  const { outline } = lapChart(CAREER.length, TABLE.outline.every);
  const points = new Float32Array((outline.length / 2) * 3);
  for (let i = 0; i < outline.length / 2; i++) {
    points[i * 3] = (outline[i * 2]! - 0.5) * TABLE.outline.across;
    points[i * 3 + 2] = (outline[i * 2 + 1]! - 0.5) * TABLE.outline.across;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(points, 3));
  return geometry;
}

/** The outline of the circuit in light, turning slowly over the table. */
function TurningCircuit() {
  const loop = useRef<Group>(null);
  const geometry = useMemo(() => outlineGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ clock }) => {
    if (!loop.current || prefersReducedMotion()) return;
    loop.current.rotation.y = (clock.elapsedTime / TABLE.outline.period) * Math.PI * 2;
  });
  return (
    <group ref={loop} position={[TABLE.x, TABLE.outline.y, TABLE.z]} rotation={[0.35, 0, 0]}>
      <lineLoop geometry={geometry}>
        <lineBasicMaterial color={PALETTE.accent} />
      </lineLoop>
    </group>
  );
}

/**
 * The garage (docs/world.md, "The garage"): the first view, and Career. Built from the numbers
 * in `core/garage.ts`: the shell, the screens' frames and the props as one merged mesh; the
 * strips of light as another; halos as flat additive sheets; one warm lamp; the name in lit
 * cubes on the back wall; five screens sharing one canvas texture, redrawn when the route
 * changes and when the skills move on; and seven start lamps on the fascia, lit up to the open
 * stop; the monogram on the fascia and the floor; and the circuit's outline turning over the
 * table. A click on the shell opens Career.
 */
export function Garage() {
  const route = useSyncExternalStore(subscribeRoute, currentRoute);
  const shell = useMemo(
    () =>
      mergeParts(
        [...shellBoxes(), ...screenFrames(), ...propBoxes()].map(boxFrom).concat(tyreParts()),
      ),
    [],
  );
  const strips = useMemo(() => mergeParts(lightStrips().map(boxFrom)), []);
  // The halos are flat sheets that face the opening, not points: a point sprite has no upper
  // size, and the camera comes within a metre or two of these when the car is indoors.
  const halos = useMemo(
    () =>
      mergeParts(
        haloSpots().map((h): Part => ({
          geometry: new PlaneGeometry(HALO.width, HALO.height),
          colour: PALETTE[h.colour],
          at: h.at,
        })),
      ),
    [],
  );
  const screens = useMemo(() => screenGeometry(), []);
  const monograms = useMemo(() => monogramGeometry(), []);
  const monogram = useMemo(() => monogramTexture(), []);
  const glow = useMemo(() => glowTexture(), []);
  const atlas = useMemo(() => createScreenAtlas(lapChart(CAREER.length)), []);
  const page = useRef(0);
  useEffect(
    () => () => {
      shell.dispose();
      strips.dispose();
      halos.dispose();
      screens.dispose();
      monograms.dispose();
      glow.dispose();
      atlas.texture.dispose();
    },
    [shell, strips, halos, screens, monograms, glow, atlas],
  );

  const content = useMemo(() => screensFor(route, SOURCE, 0), [route]);
  useEffect(() => {
    atlas.draw(screensFor(route, SOURCE, page.current));
    // The skills move on one line at a time; under reduced motion they hold still.
    const timer = window.setInterval(() => {
      if (prefersReducedMotion() || document.hidden) return;
      page.current += 1;
      atlas.drawSkills(screensFor(route, SOURCE, page.current));
    }, SKILLS_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [atlas, route]);

  return (
    <group position={[GARAGE.x, 0, GARAGE.z]} rotation={[0, GARAGE_TURN, 0]}>
      <mesh geometry={shell} {...opens(CAREER_ROUTE)}>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      <mesh geometry={strips}>
        <meshBasicMaterial vertexColors />
      </mesh>
      <mesh geometry={halos} renderOrder={1}>
        <meshBasicMaterial
          map={glow}
          vertexColors
          transparent
          opacity={HALO.opacity}
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <pointLight
        position={ROOM_LIGHT.at}
        color={PALETTE.signWarm}
        intensity={ROOM_LIGHT.intensity}
        distance={ROOM_LIGHT.distance}
        decay={ROOM_LIGHT.decay}
      />
      <mesh geometry={screens}>
        <meshBasicMaterial map={atlas.texture} />
      </mesh>
      <mesh geometry={monograms}>
        <meshBasicMaterial map={monogram} transparent />
      </mesh>
      <TurningCircuit />
      <WallName />
      <StartLamps lit={content.lamps} glow={glow} />
    </group>
  );
}
