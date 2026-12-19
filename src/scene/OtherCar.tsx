import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { CAR, type Body, type CarInput } from '../core/car.ts';
import { createCarInput } from '../core/input.ts';
import { BOOST_STRIPS, JUMP_RAMPS, OTHER_START, WORLD, surfaceAt } from '../core/layout.ts';
import { PALETTE } from '../core/palette.ts';
import { PACE, createPace, type Pace, paceCap, stepPace } from '../core/pace.ts';
import { advance, createSim, placeSim, type Sim } from '../core/sim.ts';
import { nearestOnTrack, poseAt, trackLength } from '../core/track.ts';
import { otherBonks } from '../state/bonk.ts';
import { carPose } from '../state/carPose.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { OTHERS_COUNT, otherBodies, otherPoses } from '../state/otherCars.ts';
import { clock } from '../state/overture.ts';
import { currentRoute } from '../state/route.ts';
import { Car, type CarColours } from './Car.tsx';
import { writePose } from './Driver.tsx';

/** After the `Driver` (−2) has written the visitor's pose, before the car's model (−1.5). */
const OTHER_PRIORITY = -1.8;

/** The camera counts as a blocker only below this height (metres), and with this radius. */
const CAMERA_LOW = 4;
const CAMERA_RADIUS = 0.6;
/** A camera that moves further than this in one frame has been cut to a new place. */
const CAMERA_CUT = 5;

/** Only car 0 of the lists is drawn so far. */
const otherPose = otherPoses[0]!;
const otherBody = otherBodies[0]!;
const otherBonk = otherBonks[0]!;

const COLOURS: CarColours = {
  body: PALETTE.otherLivery,
  accent: PALETTE.otherAccent,
  helmet: PALETTE.kerbWhite,
};

const body = (r: number): Body => ({ on: false, x: 0, z: 0, vx: 0, vz: 0, r });

/** Writes a sim's car as a moving circle: place and velocity in metres a second. */
function bodyOf(sim: Readonly<Sim>, out: Body): void {
  const { x, z, heading, speed } = sim.state;
  out.x = x;
  out.z = z;
  out.vx = Math.sin(heading) * speed;
  out.vz = Math.cos(heading) * speed;
}

const here = { index: 0, distance: 0, along: 0 };
const start = { x: 0, z: 0, heading: 0 };

/** On the centre line behind the grid and the landing's camera, already rolling (`OTHER_START`). */
function placeBehindGrid(sim: Sim): void {
  placeSim(sim, poseAt(trackLength - OTHER_START.behind, start));
  sim.state.speed = OTHER_START.speed;
  sim.previous.speed = OTHER_START.speed;
}

/**
 * The other car (docs/world.md, "The other car"): the visitor's car in other colours, lapping the
 * circuit on its own. It has its own sim, the same as the visitor's, steered by `core/pace.ts`,
 * which gives way to the visitor's car and the low camera. Not there under reduced motion, nor
 * while the opening show plays; when it ends the car rolls in from behind the grid.
 */
export function OtherCar() {
  return OTHERS_COUNT > 0 ? <Lapping /> : null;
}

interface Run {
  sim: Sim;
  pace: Pace;
  input: CarInput;
  blockers: readonly [Body, Body];
  camera: { x: number; z: number; seen: boolean };
  stuck: number;
  hidden: boolean;
}

/** One frame of the other car: the pace rule, the sim, the pose and the group. */
function stepOther(
  run: Run,
  group: Group | null,
  at: Readonly<{ x: number; y: number; z: number }>,
  dt: number,
): void {
  const { sim, pace, input, blockers, camera } = run;
  const [visitor, eye] = blockers;
  if (prefersReducedMotion() || clock.playing) {
    if (group) group.visible = false;
    otherBody.on = false;
    run.hidden = true;
    return;
  }
  if (run.hidden) {
    placeBehindGrid(sim);
    pace.offset = 0;
    pace.chosen = 0;
    pace.yieldLeft = 0;
    run.stuck = 0;
    run.hidden = false;
    if (group) group.visible = true;
  }
  const frame = Math.min(Math.max(dt, 1e-3), 0.1);

  visitor.on = true;
  visitor.x = carPose.x;
  visitor.z = carPose.z;
  visitor.vx = Math.sin(carPose.heading) * carPose.speed;
  visitor.vz = Math.cos(carPose.heading) * carPose.speed;

  const jump = Math.hypot(at.x - camera.x, at.z - camera.z);
  const moving = camera.seen && jump <= CAMERA_CUT;
  eye.on = at.y < CAMERA_LOW;
  eye.x = at.x;
  eye.z = at.z;
  eye.vx = moving ? (at.x - camera.x) / frame : 0;
  eye.vz = moving ? (at.z - camera.z) / frame : 0;
  camera.x = at.x;
  camera.z = at.z;
  camera.seen = true;

  nearestOnTrack(carPose.x, carPose.z, here);
  pace.cap = paceCap(
    sim.nearest.along,
    here.along,
    carPose.speed,
    currentRoute().space === 'drive',
  );
  stepPace(pace, sim.state, blockers, frame, input);
  sim.jumpOn = true;
  advance(sim, input, frame);

  // Stopped with the throttle down and nothing to wait for: back on the centre line.
  if (input.throttle > 0 && sim.state.speed < 1) run.stuck += frame;
  else run.stuck = 0;
  if (run.stuck >= PACE.stuck) {
    placeSim(sim, poseAt(sim.nearest.along, start));
    run.stuck = 0;
  }

  writePose(sim, input.throttle, otherPose);
  bodyOf(sim, otherBody);
  otherBody.on = true;
  group?.position.set(otherPose.x, 0, otherPose.z);
  group?.rotation.set(0, otherPose.heading, 0);
}

function Lapping() {
  const group = useRef<Group>(null);
  const run = useMemo(
    () => ({
      sim: createSim(
        WORLD,
        surfaceAt,
        poseAt(trackLength - OTHER_START.behind, start),
        JUMP_RAMPS,
        BOOST_STRIPS,
      ),
      pace: createPace(),
      input: createCarInput(),
      blockers: [body(CAR.radius), body(CAMERA_RADIUS)] as const,
      camera: { x: 0, z: 0, seen: false },
      stuck: 0,
      hidden: true,
    }),
    [],
  );

  useFrame((state, dt) => stepOther(run, group.current, state.camera.position, dt), OTHER_PRIORITY);

  return (
    <group ref={group} visible={false}>
      <Car pose={otherPose} colours={COLOURS} plate={false} bonk={otherBonk} />
    </group>
  );
}
