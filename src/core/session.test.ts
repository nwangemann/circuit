import { describe, expect, it } from 'vitest';
import { wrapAngle, type CarInput } from './car.ts';
import { steerToward } from './driver.ts';
import {
  GRID_POSE,
  PADDOCK,
  PLACE_BOXES,
  START_POSE,
  TOWER,
  areaIndexAt,
  boxFor,
  zoneIndexAt,
  LEAVE,
  rollStart,
} from './layout.ts';
import { DRIVE, LANDING, formatRoute, type Known, type Route } from './route.ts';
import {
  SESSION,
  createSession,
  resetSession,
  stepSession,
  type Session,
  type SessionContext,
} from './session.ts';
import { placeSim } from './sim.ts';
import { nearestOnTrack } from './track.ts';

const KNOWN: Known = {
  stops: ['s1', 's2', 's3', 's4', 's5', 's6'],
  projects: ['a', 'b', 'c', 'd', 'e', 'f'],
};
const CTX: SessionContext = { known: KNOWN, reduced: false };
const REDUCED: SessionContext = { known: KNOWN, reduced: true };

/** Every route other than Drive: 15 with six stops and six projects. */
const ROUTES: readonly Route[] = [
  { space: 'career', stop: null },
  ...KNOWN.stops.map((stop): Route => ({ space: 'career', stop })),
  { space: 'projects', project: null },
  ...KNOWN.projects.map((project): Route => ({ space: 'projects', project })),
  { space: 'contact' },
];

const DT = 1 / 60;
const IDLE: CarInput = { throttle: 0, steer: 0 };
const GO: CarInput = { throttle: 1, steer: 0 };
const PROJECTS: Route = { space: 'projects', project: null };
const PROJECTS_BOX = PLACE_BOXES[1]!;

interface Run {
  opened: string[];
  left: number;
}

/** Runs `seconds` of frames on one route with one input, and records the events. */
function run(
  s: Session,
  route: Route,
  input: CarInput,
  seconds: number,
  ctx = CTX,
  log: Run = { opened: [], left: 0 },
): Run {
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    const e = stepSession(s, route, input, DT, ctx);
    if (e.kind === 'open') log.opened.push(formatRoute(e.route!));
    if (e.kind === 'leave') log.left++;
  }
  return log;
}

/**
 * Drives in Drive toward a point and stops on it: steer toward it, throttle while far, brake to a
 * stop near it. Gives up after `seconds`. Records events.
 */
function driveTo(s: Session, x: number, z: number, seconds = 10, log?: Run): Run {
  const out = log ?? { opened: [], left: 0 };
  const input: CarInput = { throttle: 0, steer: 0 };
  for (let t = 0; t < seconds; t += DT) {
    const car = s.sim.state;
    const d = Math.hypot(x - car.x, z - car.z);
    input.steer = d > 1 ? steerToward(car, x, z) : 0;
    const stopping = (car.speed * car.speed) / (2 * 30) + 0.5;
    input.throttle = d > stopping ? 1 : car.speed > 0.6 ? -1 : 0;
    run(s, DRIVE, input, DT, CTX, out);
    if (d < 0.8 && Math.abs(car.speed) < 0.05) break;
  }
  return out;
}

/** A session with the car on the paddock pad, 12 m east of the projects box, facing it. */
function nearProjects(): Session {
  const s = createSession();
  run(s, DRIVE, IDLE, DT);
  placeSim(s.sim, { x: PROJECTS_BOX.x + 12, z: PROJECTS_BOX.z, heading: -Math.PI / 2 });
  return s;
}

/** What opens when the car is put down at rest at a point on the Drive route and left there. */
function openedAt(x: number, z: number, heading: number): string[] {
  const s = createSession();
  run(s, DRIVE, IDLE, DT);
  placeSim(s.sim, { x, z, heading });
  return run(s, DRIVE, IDLE, SESSION.parkDwell + 0.1).opened;
}

describe('the start', () => {
  it('is in the garage, at rest, nose out', () => {
    const s = createSession();
    expect(s.sim.state).toMatchObject({ x: START_POSE.x, z: START_POSE.z, speed: 0 });
    expect(s.sim.state.heading).toBeCloseTo(-Math.PI / 2);
    expect(zoneIndexAt(START_POSE.x, START_POSE.z)).toBe(0);
  });

  it('does not open Career while the car sits in the garage, but does once it has been out', () => {
    const s = createSession();
    expect(run(s, DRIVE, IDLE, 3).opened).toEqual([]);
    expect(s.zone).toBe(-1);
    // Drive out of the garage, stop, then back into it in reverse.
    const log = run(s, DRIVE, GO, 1.2);
    expect(zoneIndexAt(s.sim.state.x, s.sim.state.z)).toBe(-1);
    run(s, DRIVE, { throttle: -1, steer: 0 }, 0.4, CTX, log);
    expect(log.opened).toEqual([]);
    while (s.sim.state.x < START_POSE.x - 1.5)
      run(s, DRIVE, { throttle: -1, steer: 0 }, DT, CTX, log);
    run(s, DRIVE, { throttle: 1, steer: 0 }, 0.2, CTX, log);
    run(s, DRIVE, IDLE, 2, CTX, log);
    expect(zoneIndexAt(s.sim.state.x, s.sim.state.z)).toBe(0);
    expect(log.opened).toEqual(['#/career']);
  });

  it('returns there with R, with Career disarmed again', () => {
    const s = createSession();
    run(s, DRIVE, GO, 2);
    resetSession(s);
    expect(s.sim.state).toMatchObject({ x: START_POSE.x, z: START_POSE.z, speed: 0 });
    expect(run(s, DRIVE, IDLE, 2).opened).toEqual([]);
  });
});

describe('parking', () => {
  it('opens a box once when the car stops in it', () => {
    const s = nearProjects();
    const log = driveTo(s, PROJECTS_BOX.x, PROJECTS_BOX.z);
    expect(zoneIndexAt(s.sim.state.x, s.sim.state.z)).toBe(1);
    run(s, DRIVE, IDLE, 3, CTX, log);
    expect(log.opened).toEqual(['#/projects']);
  });

  it('shows the place button while stopped in an armed box, until it opens', () => {
    const s = createSession();
    run(s, DRIVE, IDLE, DT);
    expect(s.zone).toBe(-1);
    placeSim(s.sim, PROJECTS_BOX);
    expect(run(s, DRIVE, IDLE, SESSION.parkDwell - 2 * DT).opened).toEqual([]);
    expect(s.zone).toBe(1);
    expect(run(s, DRIVE, IDLE, 4 * DT).opened).toEqual(['#/projects']);
    expect(s.zone).toBe(-1);
  });

  it('does not re-open after Escape while the car sits there', () => {
    const s = nearProjects();
    driveTo(s, PROJECTS_BOX.x, PROJECTS_BOX.z);
    const log = run(s, DRIVE, IDLE, 1);
    expect(log.opened).toEqual(['#/projects']);
    // The Driver follows the event; then Escape takes the route to Drive.
    run(s, PROJECTS, IDLE, 1);
    expect(run(s, DRIVE, IDLE, 5).opened).toEqual([]);
    expect(s.zone).toBe(-1);
  });

  it('re-opens once the car has moved off and stopped again in the area', () => {
    const s = nearProjects();
    driveTo(s, PROJECTS_BOX.x, PROJECTS_BOX.z);
    run(s, DRIVE, IDLE, 1);
    run(s, PROJECTS, IDLE, 1);
    const log = run(s, DRIVE, IDLE, 1);
    // The car faces west. A short move ahead, less than the re-arm distance, and a stop: shut.
    driveTo(s, PROJECTS_BOX.x - (SESSION.rearm - 3), PROJECTS_BOX.z, 10, log);
    run(s, DRIVE, IDLE, 2, CTX, log);
    expect(log.opened).toEqual([]);
    // On west, still on the pad, into the bays' slices: a stop there opens a project.
    driveTo(s, PROJECTS_BOX.x - 14, PROJECTS_BOX.z, 10, log);
    run(s, DRIVE, IDLE, 2, CTX, log);
    expect(log.opened).toHaveLength(1);
    expect(log.opened[0]).toMatch(/^#\/projects\/[a-f]$/);
  });

  it('opens a place wherever the car stops in its area', () => {
    // The far corner of the garage, the edge of the paddock pad in bay 4's slice, and behind
    // the tower.
    expect(openedAt(108, 4, 0)).toEqual(['#/career']);
    const a = ((117.5 + 25 * 4) * Math.PI) / 180;
    expect(openedAt(PADDOCK.x + 24 * Math.cos(a), PADDOCK.z + 24 * Math.sin(a), 0)).toEqual([
      '#/projects/e',
    ]);
    expect(openedAt(TOWER.x - 8, TOWER.z, 0)).toEqual(['#/contact']);
    // Off every area, nothing.
    expect(openedAt(88, -3, 0)).toEqual([]);
  });

  it('waits for the car to stand still, not merely to slow down', () => {
    const s = nearProjects();
    // Creep west through the middle of the pad below walking pace but above the stop speed.
    const creep: CarInput = { throttle: 0, steer: 0 };
    const log: Run = { opened: [], left: 0 };
    for (let t = 0; t < 4; t += DT) {
      creep.throttle = s.sim.state.speed < 1 ? 1 : 0;
      run(s, DRIVE, creep, DT, CTX, log);
    }
    expect(log.opened).toEqual([]);
  });

  it('never opens a box the car passes through at speed', () => {
    const s = createSession();
    run(s, DRIVE, IDLE, DT);
    placeSim(s.sim, { x: PROJECTS_BOX.x + 25, z: PROJECTS_BOX.z, heading: -Math.PI / 2 });
    // Full throttle west, straight through the box, across the pad.
    const log = run(s, DRIVE, GO, 3);
    expect(s.sim.state.x).toBeLessThan(PROJECTS_BOX.x - 10);
    expect(log.opened).toEqual([]);
  });

  it('opens the projects overview at a bay with no project in it', () => {
    const s = createSession();
    const few: SessionContext = { known: { stops: [], projects: ['a'] }, reduced: false };
    const bay = PLACE_BOXES[3]!;
    stepSession(s, DRIVE, IDLE, DT, few);
    placeSim(s.sim, bay);
    const opened: string[] = [];
    for (let t = 0; t < 2; t += DT) {
      const e = stepSession(s, DRIVE, IDLE, DT, few);
      if (e.kind === 'open') opened.push(formatRoute(e.route!));
    }
    expect(opened).toEqual(['#/projects']);
  });
});

describe('the valet', () => {
  it.each(ROUTES.map((r) => [formatRoute(r), r] as const))(
    'puts the car in the box for %s, at rest',
    (_, route) => {
      for (const ctx of [CTX, REDUCED]) {
        const s = createSession();
        run(s, DRIVE, GO, 1.5, ctx);
        run(s, route, IDLE, ctx.reduced ? DT : 3, ctx);
        const box = boxFor(route, KNOWN);
        const car = s.sim.state;
        expect(Math.hypot(car.x - box.x, car.z - box.z)).toBeLessThan(0.05);
        expect(car.speed).toBe(0);
        // Sent by a link from outside the box, it faces out.
        expect(Math.abs(wrapAngle(car.heading - box.heading))).toBeLessThan(0.01);
      }
    },
  );

  it('places the car at once on the first frame, and from far off', () => {
    const s = createSession();
    const contact: Route = { space: 'contact' };
    run(s, contact, IDLE, DT);
    expect(s.sim.state).toMatchObject({ x: PLACE_BOXES[8]!.x, z: PLACE_BOXES[8]!.z });
    // From the tower to the garage is far: placed, not glided.
    run(s, { space: 'career', stop: null }, IDLE, DT);
    expect(s.sim.state).toMatchObject({ x: START_POSE.x, z: START_POSE.z });
  });

  it('glides when near: from one bay to the next it moves part way in one frame', () => {
    const s = createSession();
    run(s, { space: 'projects', project: 'a' }, IDLE, 1);
    const from = PLACE_BOXES[2]!;
    const to = PLACE_BOXES[3]!;
    run(s, { space: 'projects', project: 'b' }, IDLE, DT);
    const moved = Math.hypot(s.sim.state.x - from.x, s.sim.state.z - from.z);
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(Math.hypot(to.x - from.x, to.z - from.z) / 2);
    run(s, { space: 'projects', project: 'b' }, IDLE, 3);
    expect(Math.hypot(s.sim.state.x - to.x, s.sim.state.z - to.z)).toBeLessThan(0.05);
  });

  it('keeps the heading of a car that drove into the box, and only centres it', () => {
    const s = nearProjects();
    // Arrive heading west, a little off centre, then the box opens.
    driveTo(s, PROJECTS_BOX.x + 1, PROJECTS_BOX.z + 0.5);
    const heading = s.sim.state.heading;
    run(s, PROJECTS, IDLE, 3);
    expect(Math.hypot(s.sim.state.x - PROJECTS_BOX.x, s.sim.state.z - PROJECTS_BOX.z)).toBeLessThan(
      0.05,
    );
    expect(s.sim.state.heading).toBeCloseTo(heading, 5);
  });

  it('leaves the car where it is on returning to Drive, and it drives from there', () => {
    const s = createSession();
    run(s, PROJECTS, IDLE, 1);
    run(s, DRIVE, IDLE, 1);
    expect(s.sim.state).toMatchObject({ x: PROJECTS_BOX.x, z: PROJECTS_BOX.z, speed: 0 });
    run(s, DRIVE, GO, 1);
    expect(s.sim.state.speed).toBeGreaterThan(5);
  });
});

describe('leaving', () => {
  it('sends leave once after 0.25 s of throttle, and not for steering alone', () => {
    const s = createSession();
    run(s, PROJECTS, IDLE, 1);
    expect(run(s, PROJECTS, { throttle: 0, steer: 1 }, 1).left).toBe(0);
    expect(run(s, PROJECTS, GO, SESSION.leaveHold - 2 * DT).left).toBe(0);
    expect(run(s, PROJECTS, GO, 2).left).toBe(1);
    // Let go and hold again: one more. The brake counts too.
    run(s, PROJECTS, IDLE, DT);
    expect(run(s, PROJECTS, { throttle: -1, steer: 0 }, 1).left).toBe(1);
  });

  it.each(ROUTES.map((r) => [formatRoute(r), r] as const))(
    'from %s, the car then drives 10 m without touching anything',
    (_, route) => {
      const s = createSession();
      run(s, route, IDLE, 1);
      const log = run(s, route, GO, 0.5);
      expect(log.left).toBe(1);
      // The Driver follows `leave` with the Drive route.
      const start = { x: s.sim.state.x, z: s.sim.state.z };
      let touched = false;
      for (let t = 0; t < 5; t += DT) {
        stepSession(s, DRIVE, GO, DT, CTX);
        if (s.sim.contact.touching) touched = true;
        if (Math.hypot(s.sim.state.x - start.x, s.sim.state.z - start.z) >= 10) break;
      }
      expect(Math.hypot(s.sim.state.x - start.x, s.sim.state.z - start.z)).toBeGreaterThanOrEqual(
        10,
      );
      expect(touched).toBe(false);
      // Driving off does not open the place just left.
      expect(run(s, DRIVE, IDLE, 2).opened).toEqual([]);
    },
  );
});

describe('the session', () => {
  it('keeps the nearest place on the track current after every frame', () => {
    const s = createSession();
    const probe = { index: 0, distance: 0, along: 0 };
    const check = () => {
      nearestOnTrack(s.sim.state.x, s.sim.state.z, probe);
      expect(s.sim.nearest).toEqual(probe);
    };
    check();
    for (let i = 0; i < 120; i++) {
      stepSession(s, DRIVE, { throttle: 1, steer: 0.3 }, DT, CTX);
      check();
    }
    run(s, { space: 'contact' }, IDLE, DT);
    check();
  });

  it('allocates nothing on steady frames: the same objects come back changed', () => {
    const s = createSession();
    const { sim, event, springs, target } = s;
    const { state, nearest, contact } = sim;
    const first = stepSession(s, DRIVE, GO, DT, CTX);
    run(s, DRIVE, GO, 1);
    run(s, PROJECTS, GO, 1);
    expect(stepSession(s, DRIVE, IDLE, DT, CTX)).toBe(first);
    expect(first).toBe(event);
    expect(s.sim).toBe(sim);
    expect(sim.state).toBe(state);
    expect(sim.nearest).toBe(nearest);
    expect(sim.contact).toBe(contact);
    expect(s.springs).toBe(springs);
    expect(s.target).toBe(target);
  });
});

function onGrid(s: Session): void {
  expect(s.sim.state.x).toBe(GRID_POSE.x);
  expect(s.sim.state.z).toBe(GRID_POSE.z);
  expect(s.sim.state.heading).toBe(GRID_POSE.heading);
  expect(s.sim.state.speed).toBe(0);
}

describe('the landing', () => {
  it('starts the car on the grid, at rest, from the first frame', () => {
    const s = createSession();
    stepSession(s, LANDING, IDLE, DT, CTX);
    onGrid(s);
    expect(areaIndexAt(GRID_POSE.x, GRID_POSE.z)).toBe(-1);
    expect(s.zone).toBe(-1);
  });

  it('holds the car there against steering, and opens nothing however long it waits', () => {
    const s = createSession();
    const log = run(s, LANDING, { throttle: 0, steer: 1 }, 3);
    onGrid(s);
    expect(log).toEqual({ opened: [], left: 0 });
  });

  it('sends leave once after 0.25 s of throttle, and the car then drives off from the grid', () => {
    const s = createSession();
    expect(run(s, LANDING, GO, SESSION.leaveHold - 2 * DT).left).toBe(0);
    expect(run(s, LANDING, GO, 1).left).toBe(1);
    onGrid(s);
    run(s, DRIVE, GO, 2);
    // Heading π is toward −Z, up the main straight.
    expect(s.sim.state.z).toBeLessThan(GRID_POSE.z - 5);
    expect(Math.abs(s.sim.state.x - GRID_POSE.x)).toBeLessThan(1);
    expect(s.disarmed).toBe(-1);
  });

  it('still puts the car back in the garage on a reset', () => {
    const s = createSession();
    run(s, LANDING, IDLE, 0.5);
    run(s, DRIVE, GO, 1);
    resetSession(s);
    expect(s.sim.state.x).toBe(START_POSE.x);
    expect(s.sim.state.z).toBe(START_POSE.z);
    // The garage does not open under the car it was just put in.
    expect(run(s, DRIVE, IDLE, 2).opened).toEqual([]);
  });

  it('hands the car to the valet when a place is opened from the grid, and takes it back', () => {
    const s = createSession();
    run(s, LANDING, IDLE, 0.5);
    run(s, PROJECTS, IDLE, 3);
    expect(Math.hypot(s.sim.state.x - PROJECTS_BOX.x, s.sim.state.z - PROJECTS_BOX.z)).toBeLessThan(
      0.1,
    );
    stepSession(s, LANDING, IDLE, DT, CTX);
    onGrid(s);
  });

  it('rolls the car back into the garage when Career is chosen, stopping as the camera arrives', () => {
    const s = createSession();
    const CAREER: Route = { space: 'career', stop: null };
    const box = PLACE_BOXES[0]!;
    run(s, LANDING, IDLE, 0.5);
    stepSession(s, CAREER, IDLE, DT, CTX);
    const from = rollStart();
    expect(Math.hypot(s.sim.state.x - from.x, s.sim.state.z - from.z)).toBeLessThan(0.1);
    let x = s.sim.state.x;
    for (let t = DT; t < LEAVE.career.seconds - DT; t += DT) {
      stepSession(s, CAREER, IDLE, DT, CTX);
      // Always toward the box, never past it, nose out.
      expect(s.sim.state.x).toBeGreaterThanOrEqual(x);
      expect(s.sim.state.x).toBeLessThanOrEqual(box.x);
      expect(s.sim.state.heading).toBeCloseTo(box.heading, 9);
      x = s.sim.state.x;
    }
    run(s, CAREER, IDLE, 2 * DT);
    expect(s.sim.state.x).toBeCloseTo(box.x, 6);
    expect(s.roll).toBe(-1);
  });

  it('puts the car straight in the box under reduced motion, from a link, or for another place', () => {
    const CAREER: Route = { space: 'career', stop: null };
    const box = PLACE_BOXES[0]!;
    const reduced = createSession();
    run(reduced, LANDING, IDLE, 0.5, REDUCED);
    stepSession(reduced, CAREER, IDLE, DT, REDUCED);
    expect(reduced.sim.state.x).toBeCloseTo(box.x, 6);
    const linked = createSession();
    stepSession(linked, CAREER, IDLE, DT, CTX);
    expect(linked.sim.state.x).toBeCloseTo(box.x, 6);
    const driving = createSession();
    run(driving, DRIVE, IDLE, 0.5);
    stepSession(driving, CAREER, IDLE, DT, CTX);
    expect(driving.roll).toBe(-1);
  });

  it('lets the visitor drive off mid-roll, from where the car is', () => {
    const s = createSession();
    const CAREER: Route = { space: 'career', stop: null };
    run(s, LANDING, IDLE, 0.5);
    const log = run(s, CAREER, GO, 1);
    expect(log.left).toBe(1);
    const x = s.sim.state.x;
    expect(x).toBeLessThan(PLACE_BOXES[0]!.x - 0.5);
    run(s, DRIVE, IDLE, DT);
    expect(s.sim.state.x).toBeCloseTo(x, 1);
  });

  it('allocates nothing while it waits', () => {
    const s = createSession();
    const { sim, event } = s;
    const { state } = sim;
    const first = stepSession(s, LANDING, GO, DT, CTX);
    run(s, LANDING, GO, 1);
    expect(stepSession(s, LANDING, IDLE, DT, CTX)).toBe(first);
    expect(first).toBe(event);
    expect(s.sim.state).toBe(state);
  });
});
