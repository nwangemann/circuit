import { wrapAngle, type CarInput } from './car.ts';
import { stepSpring, type Spring } from './damp.ts';
import {
  PLACE_BOXES,
  START_POSE,
  WORLD,
  boxIndexFor,
  routeForBox,
  surfaceAt,
  zoneIndexAt,
} from './layout.ts';
import type { Known, Route } from './route.ts';
import { advance, createSim, placeSim, type Pose, type Sim } from './sim.ts';

/**
 * The car's session: driving on the Drive route, parking to open a place, and on any other route
 * the valet that holds the car in that place's box until the visitor drives away. One pure
 * machine, so the hand-overs between driving and visiting are tested without a browser. The
 * Driver calls `stepSession` once a frame and acts on the event it returns.
 */
export const SESSION = {
  /** Below this speed (m/s) in an armed box, the car counts as stopped. */
  parkSpeed: 1.5,
  /** Seconds stopped in an armed box before it opens. */
  parkDwell: 0.5,
  /** Seconds of throttle or brake on a visit before the car drives away. */
  leaveHold: 0.25,
  /** Further than this (metres) from a visit's box, the valet places the car instead of gliding. */
  placeBeyond: 40,
  /** The valet's spring, 1/s. */
  valetOmega: 5,
} as const;

/** What a frame of the session asks the Driver to do. `route` is set only for `open`. */
export interface SessionEvent {
  kind: 'none' | 'open' | 'leave';
  route: Route | null;
}

export interface SessionContext {
  known: Known;
  /** Reduced motion: the valet places the car instead of gliding it. */
  reduced: boolean;
}

export interface Session {
  sim: Sim;
  /** False until the first `stepSession`; the first visit frame places the car, never glides. */
  started: boolean;
  /** The box being visited (an index into `PLACE_BOXES`), or −1 on the Drive route. */
  visiting: number;
  /** The box whose zone is disarmed until the car has been out of it, or −1. */
  disarmed: number;
  /** Seconds the car has been stopped in an armed box. */
  dwell: number;
  /** The armed box the car is in on the Drive route, or −1. The place button reads this. */
  zone: number;
  /** Seconds the throttle or brake has been held on this visit. */
  leaveHeld: number;
  /** Whether `leave` has been sent for the current hold. */
  leaveSent: boolean;
  springs: { x: Spring; z: Spring; heading: Spring };
  /** Where the valet is taking the car on this visit. */
  target: Pose;
  /** What the latest `stepSession` returned; one object, reused. */
  event: SessionEvent;
}

const CAREER_BOX = zoneIndexAt(START_POSE.x, START_POSE.z);

const spring = (): Spring => ({ value: 0, velocity: 0 });

export function createSession(): Session {
  return {
    sim: createSim(WORLD, surfaceAt, START_POSE),
    started: false,
    visiting: -1,
    disarmed: CAREER_BOX,
    dwell: 0,
    zone: -1,
    leaveHeld: 0,
    leaveSent: false,
    springs: { x: spring(), z: spring(), heading: spring() },
    target: { x: 0, z: 0, heading: 0 },
    event: { kind: 'none', route: null },
  };
}

/**
 * Puts the car back in the garage, at rest, with the career zone disarmed, as at the start. On
 * the Drive route only; on a visit the valet holds the car in its box.
 */
export function resetSession(session: Session): void {
  placeSim(session.sim, START_POSE);
  session.disarmed = CAREER_BOX;
  session.dwell = 0;
  session.zone = -1;
}

// Events are written into the session's own object, so steady frames allocate nothing.
function emit(
  session: Session,
  kind: SessionEvent['kind'],
  route: Route | null = null,
): SessionEvent {
  session.event.kind = kind;
  session.event.route = route;
  return session.event;
}

const none = (session: Session): SessionEvent => emit(session, 'none');

const scratch: Pose = { x: 0, z: 0, heading: 0 };

/** Drives on the Drive route, then sees whether the car has parked in an armed box. */
function stepDrive(
  session: Session,
  input: Readonly<CarInput>,
  dt: number,
  known: Known,
): SessionEvent {
  const { sim } = session;
  if (session.visiting >= 0) {
    // The visit ended (by driving off, Escape or the dock): the box the car sits in stays shut
    // until it has been out of it.
    session.disarmed = zoneIndexAt(sim.state.x, sim.state.z);
    session.visiting = -1;
    session.leaveHeld = 0;
    session.leaveSent = false;
  }
  advance(sim, input, dt);

  const i = zoneIndexAt(sim.state.x, sim.state.z);
  if (i < 0) session.disarmed = -1;
  const route = i >= 0 && i !== session.disarmed ? routeForBox(i, known) : null;
  if (!route) {
    session.zone = -1;
    session.dwell = 0;
    return none(session);
  }
  session.zone = i;
  session.dwell = Math.abs(sim.state.speed) < SESSION.parkSpeed ? session.dwell + dt : 0;
  if (session.dwell < SESSION.parkDwell) return none(session);
  session.disarmed = i;
  session.dwell = 0;
  session.zone = -1;
  return emit(session, 'open', route);
}

/** Starts the valet toward box `index`: chooses the heading, and places or springs from here. */
function beginVisit(session: Session, index: number, reduced: boolean): void {
  const { sim, springs, target } = session;
  const box = PLACE_BOXES[index]!;
  const car = sim.state;
  // A car that drove into the box keeps its own heading; one sent by a link takes the box's.
  const droveIn = zoneIndexAt(car.x, car.z) === index;
  target.x = box.x;
  target.z = box.z;
  target.heading = droveIn ? car.heading : box.heading;

  const far = Math.hypot(car.x - box.x, car.z - box.z) > SESSION.placeBeyond;
  const fromDriving = session.visiting < 0;
  if (!session.started || reduced || far) {
    springs.x.value = target.x;
    springs.z.value = target.z;
    springs.heading.value = target.heading;
    springs.x.velocity = springs.z.velocity = springs.heading.velocity = 0;
  } else if (fromDriving) {
    // From driving, the glide starts where the car is, at rest. Between visits the springs
    // carry on as they are, so stepping from bay to bay glides.
    springs.x.value = car.x;
    springs.z.value = car.z;
    springs.heading.value = car.heading;
    springs.x.velocity = springs.z.velocity = springs.heading.velocity = 0;
  }
  session.visiting = index;
  session.leaveHeld = 0;
  session.leaveSent = false;
}

/** Holds the car in the visited box, and sees whether the visitor wants to drive away. */
function stepVisit(
  session: Session,
  index: number,
  input: Readonly<CarInput>,
  dt: number,
  reduced: boolean,
): SessionEvent {
  if (index !== session.visiting) beginVisit(session, index, reduced);
  const { springs, target } = session;
  const omega = SESSION.valetOmega;
  stepSpring(springs.x, target.x, omega, dt);
  stepSpring(springs.z, target.z, omega, dt);
  // Turn the short way round: aim at the target heading nearest the spring's own value.
  const h = springs.heading;
  stepSpring(h, h.value + wrapAngle(target.heading - h.value), omega, dt);
  h.value = wrapAngle(h.value);
  scratch.x = springs.x.value;
  scratch.z = springs.z.value;
  scratch.heading = h.value;
  placeSim(session.sim, scratch);
  session.zone = -1;
  session.dwell = 0;

  if (input.throttle === 0) {
    session.leaveHeld = 0;
    session.leaveSent = false;
    return none(session);
  }
  session.leaveHeld += dt;
  if (session.leaveSent || session.leaveHeld < SESSION.leaveHold) return none(session);
  session.leaveSent = true;
  return emit(session, 'leave');
}

/**
 * One frame of the session for the current route. In Drive it drives and parks; on any other
 * route the valet holds the car in that route's box. Returns the session's event object: `open`
 * when the car has stopped in an armed box, `leave` when the visitor has held the throttle or
 * brake on a visit, or `none`. At most one a frame. Allocates nothing except the route of `open`.
 */
export function stepSession(
  session: Session,
  route: Route,
  input: Readonly<CarInput>,
  dt: number,
  ctx: Readonly<SessionContext>,
): SessionEvent {
  const index = boxIndexFor(route, ctx.known);
  const event =
    index < 0
      ? stepDrive(session, input, dt, ctx.known)
      : stepVisit(session, index, input, dt, ctx.reduced);
  session.started = true;
  return event;
}
