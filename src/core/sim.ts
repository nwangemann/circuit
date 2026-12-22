import {
  BOOST,
  bumpCar,
  CAR,
  createContact,
  onStrip,
  stepCar,
  tarmacTop,
  wrapAngle,
  type Body,
  type CarInput,
  type CarState,
  type Contact,
  type Steering,
  type Strip,
  type Surface,
  type World,
} from './car.ts';
import { createJump, fromLip, resetJump, stepJump, type Jump, type Ramp } from './jump.ts';
import type { TrackNearest } from './track.ts';

/**
 * What the simulation asks of the ground: which surface is under a point. It also writes the
 * nearest place on the track into `nearest`, so one search a step serves everything that needs it.
 */
export type SurfaceAt = (x: number, z: number, nearest: TrackNearest) => Surface;

/**
 * The car's motion in fixed steps of `1 / CAR.stepHz` seconds, whatever the frame rate, so the
 * same inputs give the same drive on every screen. The picture is drawn between the last two
 * steps (`poseForRender`), which keeps motion smooth when frames and steps do not line up.
 */
export interface Sim {
  /** The car after the latest step. */
  state: CarState;
  /** The car one step earlier. */
  previous: CarState;
  /** Time not yet simulated, always less than one step. */
  accumulator: number;
  world: World;
  surfaceAt: SurfaceAt;
  /**
   * What the car touched during the latest `advance`: the hardest hit of its steps, and the
   * place and scrape of the last step that touched. `touching` is false after a clear frame.
   */
  contact: Contact;
  /** The frame's hardest touch of an AI car (`bumpCar`), apart from walls: the reaction's feed. */
  bump: Contact;
  /** The nearest place on the track to `state`, kept current by every step and `placeSim`. */
  nearest: TrackNearest;
  /** The surface under `state`, which the next step drives on. */
  surface: Surface;
  /** The ramps on the lap, if any. */
  ramps: readonly Readonly<Ramp>[];
  /** The ramp the car is on or in flight from: the nearest one, and the one that launched it while it is in the air. */
  ramp: Readonly<Ramp> | null;
  /** Whether the ramp throws the car. Off (reduced motion), the ramp is flat paint. */
  jumpOn: boolean;
  /** The car's height over the ground after the latest step (`core/jump.ts`). */
  jump: Jump;
  /** That height one step earlier. */
  previousY: number;
  /** The boost strips on the lap. */
  strips: readonly Readonly<Strip>[];
  /** Whether the strip boosts. Off when it is not in the scene. */
  stripOn: boolean;
  /** Seconds of boost in hand: `BOOST.seconds` on the strip, running down after it. */
  boost: number;
  /** Times the top speed on tarmac: an AI car's `top` trait (`core/traits.ts`), 1 for the visitor's. */
  topScale: number;
  /** How the car answers the wheel: `CAR`'s, or `VISITOR_STEERING` under the visitor's hands. */
  steering: Readonly<Steering>;
  /** The AI cars. The car is pushed out of each one that is `on`, each step. */
  others: readonly Readonly<Body>[];
  /** Which of `others` the frame's hardest touch in `bump` was with, or −1 when none. */
  bumped: number;
}

export interface Pose {
  x: number;
  z: number;
  heading: number;
}

const STEP = 1 / CAR.stepHz;
/** A frame longer than this (a stall, a background tab) is treated as this long. */
const MAX_FRAME = 0.1;
/** No more than this many steps in one frame. */
const MAX_STEPS = 12;

function copyState(from: Readonly<CarState>, to: CarState): void {
  to.x = from.x;
  to.z = from.z;
  to.heading = from.heading;
  to.speed = from.speed;
  to.steer = from.steer;
}

export function createSim(
  world: World,
  surfaceAt: SurfaceAt,
  start: Readonly<Pose>,
  ramps: readonly Readonly<Ramp>[] = [],
  strips: readonly Readonly<Strip>[] = [],
): Sim {
  const state: CarState = { x: start.x, z: start.z, heading: start.heading, speed: 0, steer: 0 };
  const nearest: TrackNearest = { index: 0, distance: 0, along: 0 };
  return {
    state,
    previous: { ...state },
    accumulator: 0,
    world,
    surfaceAt,
    contact: createContact(),
    bump: createContact(),
    nearest,
    surface: surfaceAt(state.x, state.z, nearest),
    ramps,
    ramp: ramps[0] ?? null,
    jumpOn: true,
    jump: createJump(),
    previousY: 0,
    strips,
    stripOn: true,
    boost: 0,
    topScale: 1,
    steering: CAR,
    others: [],
    bumped: -1,
  };
}

/** Puts the car at `pose`, at rest, with nothing left over from before. */
/** Sets how the car answers the wheel from the next step on. */
export function setSteering(sim: Sim, steering: Readonly<Steering>): void {
  sim.steering = steering;
}

export function placeSim(sim: Sim, pose: Readonly<Pose>): void {
  sim.state.x = pose.x;
  sim.state.z = pose.z;
  sim.state.heading = wrapAngle(pose.heading);
  sim.state.speed = 0;
  sim.state.steer = 0;
  copyState(sim.state, sim.previous);
  sim.accumulator = 0;
  sim.contact.touching = false;
  sim.contact.impact = 0;
  sim.contact.scrape = 0;
  sim.bump.touching = false;
  sim.bump.impact = 0;
  sim.bump.scrape = 0;
  sim.surface = sim.surfaceAt(sim.state.x, sim.state.z, sim.nearest);
  resetJump(sim.jump);
  sim.previousY = 0;
  sim.boost = 0;
}

const stepContact = createContact();
const stepBump = createContact();

/** The ramp whose lip is nearest `along`, the short way round the lap. */
function nearestRamp(ramps: readonly Readonly<Ramp>[], along: number): Readonly<Ramp> {
  let best = ramps[0]!;
  let bestGap = Math.abs(fromLip(along, best));
  for (let i = 1; i < ramps.length; i++) {
    const gap = Math.abs(fromLip(along, ramps[i]!));
    if (gap < bestGap) {
      best = ramps[i]!;
      bestGap = gap;
    }
  }
  return best;
}

/** What the driver can do in the air: nothing. */
const NO_INPUT: Readonly<CarInput> = { throttle: 0, steer: 0 };

/**
 * One step in the air: the car carries on over the ground in a straight line at the speed it
 * left with. The wheel keeps its angle for the picture and takes effect again on landing.
 * Touching something solid still slows and turns the car as on the ground.
 */
function stepInAir(sim: Sim): void {
  const { state } = sim;
  const { speed, steer } = state;
  state.steer = 0;
  stepCar(state, NO_INPUT, STEP, 'tarmac', sim.world, stepContact);
  state.steer = steer;
  if (!stepContact.touching) state.speed = speed;
}

/**
 * Advances the simulation by one frame of `frameDt` seconds: as many whole steps as fit, with
 * the remainder carried to the next frame. Returns how many steps ran. Allocates nothing.
 */
export function advance(sim: Sim, input: Readonly<CarInput>, frameDt: number): number {
  sim.accumulator += Math.min(Math.max(frameDt, 0), MAX_FRAME);
  let steps = 0;
  const contact = sim.contact;
  contact.touching = false;
  contact.impact = 0;
  contact.scrape = 0;
  const bump = sim.bump;
  bump.touching = false;
  bump.impact = 0;
  bump.scrape = 0;
  sim.bumped = -1;
  // The small allowance keeps a frame of exactly n steps from running n − 1 through rounding.
  while (sim.accumulator >= STEP - 1e-9 && steps < MAX_STEPS) {
    copyState(sim.state, sim.previous);
    const alongBefore = sim.nearest.along;
    sim.previousY = sim.jump.y;
    if (sim.jump.airborne) stepInAir(sim);
    else
      stepCar(
        sim.state,
        input,
        STEP,
        sim.surface,
        sim.world,
        stepContact,
        tarmacTop(sim.boost) * sim.topScale,
        sim.steering,
      );
    for (let i = 0; i < sim.others.length; i++) {
      const other = sim.others[i]!;
      if (!other.on) continue;
      stepBump.impact = 0;
      if (bumpCar(sim.state, other, stepBump)) {
        stepContact.touching = true;
        stepContact.x = stepBump.x;
        stepContact.z = stepBump.z;
        stepContact.scrape = stepBump.scrape;
        stepContact.impact = Math.max(stepContact.impact, stepBump.impact);
        // `bump` keeps the frame's hardest touch, and `bumped` which car it was with.
        if (!bump.touching || stepBump.impact >= bump.impact) {
          bump.x = stepBump.x;
          bump.z = stepBump.z;
          bump.scrape = stepBump.scrape;
          bump.impact = stepBump.impact;
          sim.bumped = i;
        }
        bump.touching = true;
      }
    }
    sim.surface = sim.surfaceAt(sim.state.x, sim.state.z, sim.nearest);
    if (sim.ramps.length > 0 && sim.jumpOn) {
      const { along, distance } = sim.nearest;
      if (!sim.jump.airborne) sim.ramp = nearestRamp(sim.ramps, along);
      // `ramp` is set whenever `ramps` is not empty.
      stepJump(sim.jump, sim.ramp!, alongBefore, along, distance, sim.state.speed, STEP);
    } else if (sim.jump.y !== 0 || sim.jump.airborne) resetJump(sim.jump);
    // Driving forward over the strip fills the boost; anywhere else it runs down.
    const filling =
      sim.stripOn &&
      sim.state.speed > 0 &&
      sim.surface === 'tarmac' &&
      sim.strips.some((strip) => onStrip(sim.nearest.along, sim.nearest.distance, strip));
    sim.boost = filling ? BOOST.seconds : Math.max(0, sim.boost - STEP);
    if (stepContact.touching) {
      contact.touching = true;
      contact.x = stepContact.x;
      contact.z = stepContact.z;
      contact.scrape = stepContact.scrape;
      contact.impact = Math.max(contact.impact, stepContact.impact);
    }
    sim.accumulator = Math.max(0, sim.accumulator - STEP);
    steps++;
  }
  // After a stall, drop the time the step limit left over instead of catching up later.
  if (sim.accumulator >= STEP) sim.accumulator = 0;
  return steps;
}

/**
 * Where to draw the car this frame: between the previous step and the latest one, by how far
 * into the next step the frame is. The heading turns the short way round. Writes into `out`.
 */
export function poseForRender<T extends Pose>(sim: Readonly<Sim>, out: T): T {
  const f = Math.min(1, sim.accumulator * CAR.stepHz);
  const a = sim.previous;
  const b = sim.state;
  out.x = a.x + (b.x - a.x) * f;
  out.z = a.z + (b.z - a.z) * f;
  out.heading = wrapAngle(a.heading + wrapAngle(b.heading - a.heading) * f);
  return out;
}

/** The height to draw the car at this frame, between the last two steps like the pose. */
export function heightForRender(sim: Readonly<Sim>): number {
  const f = Math.min(1, sim.accumulator * CAR.stepHz);
  return sim.previousY + (sim.jump.y - sim.previousY) * f;
}
