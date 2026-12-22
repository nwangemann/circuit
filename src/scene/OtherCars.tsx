import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Group } from 'three';
import { CAR, type Body, type CarInput } from '../core/car.ts';
import { createCarInput } from '../core/input.ts';
import {
  BOOST_STRIPS,
  JUMP_RAMPS,
  OTHER_CARS,
  WORLD,
  otherSlot,
  surfaceAt,
} from '../core/layout.ts';
import { OVERTURE } from '../core/overture.ts';
import { AI_LIVERIES } from '../core/livery.ts';
import { fastLine } from '../core/lines.ts';
import { PACE, createPace, leadersFor, type Pace, stepPace } from '../core/pace.ts';
import { advance, createSim, placeSim, type Sim } from '../core/sim.ts';
import { traitsFor } from '../core/traits.ts';
import { poseAt } from '../core/track.ts';
import { otherBonks } from '../state/bonk.ts';
import { carPose } from '../state/carPose.ts';
import { prefersReducedMotion } from '../state/motion.ts';
import { OTHERS_COUNT, otherBodies, otherPoses } from '../state/otherCars.ts';
import { clock } from '../state/overture.ts';
import { timeScale } from '../state/tour.ts';
import { Car } from './Car.tsx';
import { writePose } from './Driver.tsx';

/** After the `Driver` (−2) has written the visitor's pose, before the cars' models (−1.5). */
const OTHER_PRIORITY = -1.8;

/** The camera counts as a blocker only below this height (metres), and with this radius. */
const CAMERA_LOW = 4;
const CAMERA_RADIUS = 0.6;
/** A camera that moves further than this in one frame has been cut to a new place. */
const CAMERA_CUT = 5;

const FRESH_PACE: Readonly<Pace> = createPace();

/** Car `i` is let go at this time on the show's clock (`OTHER_CARS`). */
const releaseAt = (i: number) => OVERTURE.camera.settle + OTHER_CARS.after + i * OTHER_CARS.ripple;

const blocker = (r: number): Body => ({ on: false, x: 0, z: 0, vx: 0, vz: 0, r });

/** Writes a sim's car as a moving circle: place and velocity in metres a second. */
function bodyOf(sim: Readonly<Sim>, out: Body): void {
  const { x, z, heading, speed } = sim.state;
  out.x = x;
  out.z = z;
  out.vx = Math.sin(heading) * speed;
  out.vz = Math.cos(heading) * speed;
}

interface Racer {
  sim: Sim;
  pace: Pace;
  input: CarInput;
  stuck: number;
  slot: { x: number; z: number; heading: number };
}

interface Field {
  racers: Racer[];
  blockers: readonly [Body, Body];
  leaders: Body[];
  camera: { x: number; z: number; seen: boolean };
  hidden: boolean;
}

const back = { x: 0, z: 0, heading: 0 };

/** On its grid slot, at rest, its pace rule as new. */
function hold(r: Racer): void {
  placeSim(r.sim, r.slot);
  Object.assign(r.pace, FRESH_PACE, { traits: r.pace.traits });
  r.stuck = 0;
}

/** One frame of one released car: the pace rule, the sim, back on the road if stuck. */
function race(field: Field, i: number, frame: number): void {
  const r = field.racers[i]!;
  const { sim, pace, input } = r;
  stepPace(
    pace,
    sim.state,
    field.blockers,
    frame,
    input,
    leadersFor(i, otherBodies, field.leaders),
    otherBodies[i],
  );
  sim.jumpOn = true;
  advance(sim, input, frame);

  // Stopped with the throttle down and nothing to wait for: back on the centre line.
  if (input.throttle > 0 && sim.state.speed < 1) r.stuck += frame;
  else r.stuck = 0;
  if (r.stuck >= PACE.stuck) {
    placeSim(sim, poseAt(sim.nearest.along, back));
    r.stuck = 0;
  }
}

/** One frame of every AI car, in index order, so each follows where the one ahead now is. */
function stepField(
  field: Field,
  groups: readonly (Group | null)[],
  at: Readonly<{ x: number; y: number; z: number }>,
  dt: number,
): void {
  const { racers, blockers, camera } = field;
  if (prefersReducedMotion()) {
    if (!field.hidden) {
      field.hidden = true;
      racers.forEach((_, i) => {
        otherBodies[i]!.on = false;
        const g = groups[i];
        if (g) g.visible = false;
      });
    }
    return;
  }
  if (field.hidden) {
    field.hidden = false;
    racers.forEach((_, i) => {
      const g = groups[i];
      if (g) g.visible = true;
    });
  }
  // The hero moment's slow motion slows the whole field with the visitor's car.
  const frame = Math.min(Math.max(dt * timeScale(), 1e-3), 0.1);

  const [visitor, eye] = blockers;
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

  racers.forEach((r, i) => {
    // Until its release time on the show's clock it stands on its slot: so it is back there when
    // the show is replayed, and let go at once when the show is skipped or never plays.
    if (clock.time < releaseAt(i)) hold(r);
    else race(field, i, frame);
    const pose = otherPoses[i]!;
    writePose(r.sim, r.input.throttle, pose);
    bodyOf(r.sim, otherBodies[i]!);
    otherBodies[i]!.on = true;
    groups[i]?.position.set(pose.x, 0, pose.z);
    groups[i]?.rotation.set(0, pose.heading, 0);
  });
}

/**
 * The AI cars (docs/world.md, "The other cars"): `OTHERS_COUNT` of them, each the visitor's car in
 * other colours with its own sim, steered by `core/pace.ts`, which passes the visitor's car and
 * the low camera and follows the AI car ahead. They stand on the grid slots behind the visitor's
 * car (`OTHER_CARS`) until they are let go one by one after the opening show's camera settles.
 * Not there under reduced motion.
 */
export function OtherCars() {
  return OTHERS_COUNT > 0 ? <Pack /> : null;
}

function Pack() {
  const groups = useRef<(Group | null)[]>([]);
  // The line the cars drive is worked out once the page is idle, before the first is let go.
  useEffect(() => {
    const idle = window.requestIdleCallback as typeof window.requestIdleCallback | undefined;
    if (idle) {
      const id = idle(() => fastLine(), { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = setTimeout(fastLine, 1500);
    return () => clearTimeout(timer);
  }, []);
  const field = useMemo<Field>(() => {
    const racers = Array.from({ length: OTHERS_COUNT }, (_, i): Racer => {
      const slot = otherSlot(i, { x: 0, z: 0, heading: 0 });
      const traits = traitsFor(i);
      const sim = createSim(WORLD, surfaceAt, slot, JUMP_RAMPS, BOOST_STRIPS);
      sim.topScale = traits.top;
      return {
        sim,
        pace: createPace(traits),
        input: createCarInput(),
        stuck: 0,
        slot,
      };
    });
    return {
      racers,
      blockers: [blocker(CAR.radius), blocker(CAMERA_RADIUS)] as const,
      leaders: [],
      camera: { x: 0, z: 0, seen: false },
      hidden: true,
    };
  }, []);

  useFrame(
    (state, dt) => stepField(field, groups.current, state.camera.position, dt),
    OTHER_PRIORITY,
  );

  return (
    <>
      {field.racers.map((_, i) => (
        <group
          key={i}
          ref={(g) => {
            groups.current[i] = g;
          }}
          visible={false}
        >
          <Car pose={otherPoses[i]!} livery={AI_LIVERIES[i]!} plate={false} bonk={otherBonks[i]!} />
        </group>
      ))}
    </>
  );
}
