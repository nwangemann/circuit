import { wrapAngle, type CarInput } from './car.ts';
import { stepSpring, type Spring } from './damp.ts';
import {
  GRID_POSE,
  JUMP_RAMPS,
  LEAVE,
  PLACE_BOXES,
  START_POSE,
  WORLD,
  BOOST_STRIP,
  areaIndexAt,
  areaOfBox,
  boxIndexFor,
  openingBoxAt,
  rollStart,
  routeForBox,
  surfaceAt,
} from './layout.ts';
import type { Known, Route } from './route.ts';
import { stepSector } from './sectors.ts';
import { advance, createSim, placeSim, type Pose, type Sim } from './sim.ts';

/**
 * The car's session: waiting on the grid on the landing, driving on the Drive route, stopping in a place's area to open it, and on any other route
 * the valet that holds the car in that place's box until the visitor drives away. One pure
 * machine, so the hand-overs between driving and visiting are tested without a browser. The
 * Driver calls `stepSession` once a frame and acts on the event it returns.
 */
export const SESSION = {
  /** Below this speed (m/s) in an armed area, the car counts as stopped. */
  parkSpeed: 0.5,
  /** Seconds stopped anywhere in an armed area before its place opens. */
  parkDwell: 0.8,
  /**
   * An area disarmed where a visit ended (or at the start) arms again once the car is this far
   * (metres) from where it was disarmed, or out of the area.
   */
  rearm: 6,
  /** Seconds of throttle or brake on a visit before the car drives away. */
  leaveHold: 0.25,
  /** Further than this (metres) from a visit's box, the valet places the car instead of gliding. */
  placeBeyond: 40,
  /** The valet's spring, 1/s. */
  valetOmega: 6,
} as const;

/** What a frame of the session asks the Driver to do. `route` is set only for `open`. */
export interface SessionEvent {
  kind: 'none' | 'open' | 'leave';
  route: Route | null;
}

export interface SessionContext {
  known: Known;
  /** Reduced motion: the valet places the car instead of gliding it, and the ramp is flat. */
  reduced: boolean;
  /** False when the ramp and the boost strip are not in the scene; taken as true when left out. */
  ramp?: boolean;
}

export interface Session {
  sim: Sim;
  /** False until the first `stepSession`; the first visit frame places the car, never glides. */
  started: boolean;
  /** The box being visited (an index into `PLACE_BOXES`), −1 on the Drive route, or −2 on the landing's grid. */
  visiting: number;
  /** The area (an index into `PLACE_AREAS`) that is disarmed, or −1. */
  disarmed: number;
  /** Where the car was when that area was disarmed. */
  disarmedAt: { x: number; z: number };
  /** Seconds the car has been stopped in an armed area. */
  dwell: number;
  /** The box stopping here would open, on the Drive route in an armed area, or −1. The place button reads this. */
  zone: number;
  /** The bay in focus on the paddock pad while driving (`core/sectors.ts`), or −1. */
  sector: number;
  /** Seconds the throttle or brake has been held on this visit. */
  leaveHeld: number;
  /** Whether `leave` has been sent for the current hold. */
  leaveSent: boolean;
  springs: { x: Spring; z: Spring; heading: Spring };
  /** Where the valet is taking the car on this visit. */
  target: Pose;
  /**
   * Seconds into the car's roll from the apron back into the garage's box (Career chosen on the
   * landing), or −1 when it is not rolling.
   */
  roll: number;
  /** What the latest `stepSession` returned; one object, reused. */
  event: SessionEvent;
}

const CAREER_AREA = areaIndexAt(START_POSE.x, START_POSE.z);

/** Where the car starts its roll into the garage. */
const ROLL_FROM = rollStart();

/** The career box's index in `PLACE_BOXES`: the box `START_POSE` is. */
const CAREER_BOX = PLACE_BOXES.indexOf(START_POSE as (typeof PLACE_BOXES)[number]);

/** Counts a held throttle or brake, and says once per hold when it has been held long enough. */
function heldToLeave(session: Session, input: Readonly<CarInput>, dt: number): boolean {
  if (input.throttle === 0) {
    session.leaveHeld = 0;
    session.leaveSent = false;
    return false;
  }
  session.leaveHeld += dt;
  if (session.leaveSent || session.leaveHeld < SESSION.leaveHold) return false;
  session.leaveSent = true;
  return true;
}

/** `Session.visiting` while the car waits on the landing's grid. */
const ON_GRID = -2;

const spring = (): Spring => ({ value: 0, velocity: 0 });

export function createSession(): Session {
  return {
    sim: createSim(WORLD, surfaceAt, START_POSE, JUMP_RAMPS, BOOST_STRIP),
    started: false,
    visiting: -1,
    disarmed: CAREER_AREA,
    disarmedAt: { x: START_POSE.x, z: START_POSE.z },
    dwell: 0,
    zone: -1,
    sector: -1,
    leaveHeld: 0,
    leaveSent: false,
    springs: { x: spring(), z: spring(), heading: spring() },
    target: { x: 0, z: 0, heading: 0 },
    roll: -1,
    event: { kind: 'none', route: null },
  };
}

/**
 * Puts the car back in the garage, at rest, with the career area disarmed, as at the start. On
 * the Drive route only; on a visit the valet holds the car in its box.
 */
export function resetSession(session: Session): void {
  placeSim(session.sim, START_POSE);
  disarmHere(session);
  session.dwell = 0;
  session.zone = -1;
  session.sector = -1;
}

/** Disarms the area the car is in, from where it is now. */
function disarmHere(session: Session): void {
  const { x, z } = session.sim.state;
  session.disarmed = areaIndexAt(x, z);
  session.disarmedAt.x = x;
  session.disarmedAt.z = z;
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

/**
 * Drives on the Drive route, then sees whether the car has stood still anywhere in an armed area
 * long enough to open its place.
 */
function stepDrive(
  session: Session,
  input: Readonly<CarInput>,
  dt: number,
  known: Known,
): SessionEvent {
  const { sim } = session;
  if (session.visiting !== -1) {
    // The visit ended (by driving off, Escape or the dock): the area the car sits in stays shut
    // until the car has moved off or left it. The grid is in no area.
    if (session.visiting >= 0) disarmHere(session);
    session.visiting = -1;
    session.leaveHeld = 0;
    session.leaveSent = false;
  }
  advance(sim, input, dt);

  const { x, z, speed } = sim.state;
  session.sector = stepSector(session.sector, x, z);
  const area = areaIndexAt(x, z);
  if (
    session.disarmed >= 0 &&
    (area !== session.disarmed ||
      Math.hypot(x - session.disarmedAt.x, z - session.disarmedAt.z) >= SESSION.rearm)
  )
    session.disarmed = -1;
  const i = area >= 0 && area !== session.disarmed ? openingBoxAt(x, z, known, session.sector) : -1;
  const route = routeForBox(i, known);
  if (!route) {
    session.zone = -1;
    session.dwell = 0;
    return none(session);
  }
  session.zone = i;
  session.dwell = Math.abs(speed) < SESSION.parkSpeed ? session.dwell + dt : 0;
  if (session.dwell < SESSION.parkDwell) return none(session);
  disarmHere(session);
  session.dwell = 0;
  session.zone = -1;
  return emit(session, 'open', route);
}

/** Starts the valet toward box `index`: chooses the heading, and places or springs from here. */
function beginVisit(session: Session, index: number, reduced: boolean): void {
  const { sim, springs, target } = session;
  const box = PLACE_BOXES[index]!;
  const car = sim.state;
  // A car that stopped in the box's area keeps its own heading; one sent by a link takes the box's.
  const droveIn = session.visiting < 0 && areaIndexAt(car.x, car.z) === areaOfBox(index);
  target.x = box.x;
  target.z = box.z;
  target.heading = droveIn ? car.heading : box.heading;

  const far = Math.hypot(car.x - box.x, car.z - box.z) > SESSION.placeBeyond;
  const fromDriving = session.visiting < 0;
  // Career chosen on the landing: the car is put out on the apron and rolls back into its box
  // while the camera cranes round to the garage.
  const rolls = session.started && !reduced && session.visiting === ON_GRID && index === CAREER_BOX;
  session.roll = rolls ? 0 : -1;
  if (rolls) {
    const from = ROLL_FROM;
    springs.x.value = from.x;
    springs.z.value = from.z;
    springs.heading.value = from.heading;
    springs.x.velocity = springs.z.velocity = springs.heading.velocity = 0;
  } else if (!session.started || reduced || far) {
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

/**
 * The roll into the garage: from `rollStart` to the box in the career move's time, eased in and
 * out, written into the valet's springs so a new visit mid-roll carries on from where the car is.
 */
function roll(session: Session, dt: number): void {
  session.roll += dt;
  const u = Math.min(1, session.roll / LEAVE.career.seconds);
  const e = u * u * (3 - 2 * u);
  const from = ROLL_FROM;
  const { springs, target } = session;
  springs.x.value = from.x + (target.x - from.x) * e;
  springs.z.value = from.z + (target.z - from.z) * e;
  springs.heading.value = target.heading;
  springs.x.velocity = springs.z.velocity = springs.heading.velocity = 0;
  if (u === 1) session.roll = -1;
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
  const h = springs.heading;
  if (session.roll >= 0) roll(session, dt);
  else {
    const omega = SESSION.valetOmega;
    stepSpring(springs.x, target.x, omega, dt);
    stepSpring(springs.z, target.z, omega, dt);
    // Turn the short way round: aim at the target heading nearest the spring's own value.
    stepSpring(h, h.value + wrapAngle(target.heading - h.value), omega, dt);
    h.value = wrapAngle(h.value);
  }
  scratch.x = springs.x.value;
  scratch.z = springs.z.value;
  scratch.heading = h.value;
  placeSim(session.sim, scratch);
  session.zone = -1;
  session.dwell = 0;
  session.sector = -1;

  return heldToLeave(session, input, dt) ? emit(session, 'leave') : none(session);
}

/**
 * The landing: the car stands on the grid, at rest, and takes no steering. Holding the throttle
 * or brake sends `leave`, as on a visit, and the car drives off from the grid.
 */
function stepLanding(session: Session, input: Readonly<CarInput>, dt: number): SessionEvent {
  if (session.visiting !== ON_GRID) {
    session.visiting = ON_GRID;
    session.leaveHeld = 0;
    session.leaveSent = false;
    // Nothing is shut when the car leaves the grid: it is in no place's area.
    session.disarmed = -1;
  }
  placeSim(session.sim, GRID_POSE);
  session.zone = -1;
  session.dwell = 0;
  session.sector = -1;
  return heldToLeave(session, input, dt) ? emit(session, 'leave') : none(session);
}

/**
 * One frame of the session for the current route. In Drive it drives and parks; on the landing
 * the car waits on the grid; on any other route the valet holds the car in that route's box. Returns the session's event object: `open`
 * when the car has stood still in an armed area, `leave` when the visitor has held the throttle or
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
  session.sim.jumpOn = !ctx.reduced && ctx.ramp !== false;
  session.sim.stripOn = ctx.ramp !== false;
  const event =
    route.space === 'landing'
      ? stepLanding(session, input, dt)
      : index < 0
        ? stepDrive(session, input, dt, ctx.known)
        : stepVisit(session, index, input, dt, ctx.reduced);
  session.started = true;
  return event;
}
