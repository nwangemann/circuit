import {
  CAR,
  createContact,
  stepCar,
  wrapAngle,
  type CarInput,
  type CarState,
  type Contact,
  type Surface,
  type World,
} from './car.ts';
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
  /** The nearest place on the track to `state`, kept current by every step and `placeSim`. */
  nearest: TrackNearest;
  /** The surface under `state`, which the next step drives on. */
  surface: Surface;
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

export function createSim(world: World, surfaceAt: SurfaceAt, start: Readonly<Pose>): Sim {
  const state: CarState = { x: start.x, z: start.z, heading: start.heading, speed: 0, steer: 0 };
  const nearest: TrackNearest = { index: 0, distance: 0, along: 0 };
  return {
    state,
    previous: { ...state },
    accumulator: 0,
    world,
    surfaceAt,
    contact: createContact(),
    nearest,
    surface: surfaceAt(state.x, state.z, nearest),
  };
}

/** Puts the car at `pose`, at rest, with nothing left over from before. */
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
  sim.surface = sim.surfaceAt(sim.state.x, sim.state.z, sim.nearest);
}

const stepContact = createContact();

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
  // The small allowance keeps a frame of exactly n steps from running n − 1 through rounding.
  while (sim.accumulator >= STEP - 1e-9 && steps < MAX_STEPS) {
    copyState(sim.state, sim.previous);
    stepCar(sim.state, input, STEP, sim.surface, sim.world, stepContact);
    sim.surface = sim.surfaceAt(sim.state.x, sim.state.z, sim.nearest);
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
