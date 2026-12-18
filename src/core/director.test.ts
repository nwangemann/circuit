import { describe, expect, it } from 'vitest';
import { CAR, wrapAngle } from './car.ts';
import { CHASE, type ChaseSubject } from './chase.ts';
import {
  DIRECTOR,
  createDirector,
  followPath,
  startMove,
  stepDirector,
  type Director,
} from './director.ts';
import { COLLIDERS, GRID_POSE, SOLIDS, landingStation, moveBetween } from './layout.ts';
import { OVERTURE, createOverture, overtureAt } from './overture.ts';
import {
  GARAGE,
  NO_INSET,
  PLACE_BOXES,
  START_POSE,
  dockInset,
  panelInset,
  stationFor,
  type Station,
} from './layout.ts';
import { DRIVE, type Route } from './route.ts';

const DT = 1 / 60;
const WIDE = 16 / 9;
const garageCar = (heading = START_POSE.heading): ChaseSubject => ({
  x: START_POSE.x,
  z: START_POSE.z,
  heading,
  speed: 0,
});
const station = (route: Route, w = 1280, h = 720, projectIndex = -1): Station =>
  stationFor(route, {
    aspect: w / h,
    projectIndex,
    inset: route.space === 'drive' ? NO_INSET : panelInset(w, h),
    dock: dockInset(h),
  });
const run = (
  d: Director,
  car: ChaseSubject,
  to: Station | null,
  seconds: number,
  each?: () => void,
  aspect = WIDE,
) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    stepDirector(d, car, to, aspect, DT, false, CAR.maxSpeed);
    each?.();
  }
};
const near = (a: readonly number[], b: readonly number[], digits = 2) => {
  for (let i = 0; i < 3; i++) expect(a[i]).toBeCloseTo(b[i]!, digits);
};

describe('the camera director', () => {
  it('is the chase camera while driving', () => {
    const d = createDirector();
    const car: ChaseSubject = { x: 70, z: 0, heading: Math.PI, speed: 0 };
    run(d, car, null, 1);
    expect(d.blend).toBe(0);
    near(d.position, [70, CHASE.up, CHASE.back]);
    near(d.target, [70, CHASE.targetY, -CHASE.ahead]);
  });

  it('starts at its station at once: the first view, or a place opened from a link', () => {
    for (const route of [DRIVE, { space: 'contact' } as const]) {
      const d = createDirector();
      const s = station(route);
      stepDirector(d, garageCar(), s, WIDE, DT, false, CAR.maxSpeed);
      expect(d.blend).toBe(1);
      near(d.position, s.position);
      near(d.target, s.target);
    }
  });

  it('swings round the car from the first view to the chase camera, never through the car', () => {
    for (const [w, h] of [
      [1280, 720],
      [375, 812],
    ] as const) {
      const d = createDirector();
      const car = garageCar();
      const vista = station(DRIVE, w, h);
      run(d, car, vista, 0.5, undefined, w / h);
      let last = [...d.position];
      let closest = Infinity;
      let jump = 0;
      const each = () => {
        closest = Math.min(
          closest,
          Math.hypot(d.position[0] - car.x, d.position[1] - 0.6, d.position[2] - car.z),
        );
        jump = Math.max(jump, Math.hypot(...d.position.map((v, i) => v - last[i]!)));
        last = [...d.position];
        // As deep as the garage, the swing stays between its side walls.
        if (d.position[0] > GARAGE.x - GARAGE.deep / 2 + DIRECTOR.indoorFade) {
          expect(Math.abs(d.position[2] - GARAGE.z)).toBeLessThan(GARAGE.wide / 2 - GARAGE.wall);
        }
      };
      run(d, car, null, 6, each, w / h);
      expect(d.blend).toBe(0);
      // It ends behind the car, deeper in the garage, having kept its distance all the way.
      expect(d.position[0]).toBeGreaterThan(car.x + 5);
      expect(closest).toBeGreaterThan(5);
      // No frame moves the camera more than a brisk pan (under 50 m/s).
      expect(jump).toBeLessThan(0.8);
    }
  });

  it('keeps inside the garage while the car drives out from under a far first view', () => {
    const d = createDirector();
    const car = garageCar();
    const aspect = 375 / 812;
    run(d, car, station(DRIVE, 375, 812), 0.5, undefined, aspect);
    const opening = GARAGE.x - GARAGE.deep / 2;
    run(
      d,
      car,
      null,
      6,
      () => {
        // The car accelerates out of the opening, toward −X.
        car.speed = Math.min(car.speed + CAR.accel * DT, CAR.maxSpeed);
        car.x -= car.speed * DT;
        const [x, , z] = d.position;
        if (x > opening + DIRECTOR.indoorFade && x < GARAGE.x + GARAGE.deep / 2) {
          expect(Math.abs(z - GARAGE.z)).toBeLessThan(GARAGE.wide / 2 - GARAGE.wall);
        }
      },
      aspect,
    );
    expect(d.blend).toBe(0);
  });

  it('glides between two stations, and cuts under reduced motion', () => {
    const d = createDirector();
    const car: ChaseSubject = { ...PLACE_BOXES[2]!, speed: 0 };
    const a = station({ space: 'projects', project: 'a' }, 1280, 720, 0);
    const b = station({ space: 'projects', project: 'b' }, 1280, 720, 1);
    run(d, car, a, 0.5);
    near(d.position, a.position);
    stepDirector(d, car, b, WIDE, DT, false, CAR.maxSpeed);
    // One frame on, it has barely left the first station.
    expect(Math.hypot(d.position[0] - a.position[0], d.position[2] - a.position[2])).toBeLessThan(
      0.5,
    );
    run(d, car, b, 4);
    near(d.position, b.position, 1);
    stepDirector(d, car, a, WIDE, DT, true, CAR.maxSpeed);
    near(d.position, a.position);
  });
});

describe('the opening show', () => {
  it("holds the camera on the show's path, and leaves it at rest at the station when it ends", () => {
    const d = createDirector();
    const rest = landingStation({ aspect: WIDE });
    const car: ChaseSubject = { ...GRID_POSE, speed: 0 };
    const show = createOverture(10, 7, 6);
    let before: number[] | null = null;
    for (let t = 0; t <= OVERTURE.duration + 1; t += DT) {
      stepDirector(d, car, rest, WIDE, DT, false, CAR.maxSpeed);
      if (t < OVERTURE.duration) {
        followPath(d, overtureAt(t, rest, show).position, show.target);
        near(d.position, show.position, 9);
        near(d.target, show.target, 9);
      }
      // No jump anywhere, the hand-over at the end included.
      if (before) {
        expect(Math.hypot(...d.position.map((v, i) => v - before![i]!))).toBeLessThan(1.5);
      }
      before = [...d.position];
    }
    near(d.position, rest.position, 6);
    near(d.target, rest.target, 6);
    expect(d.blend).toBe(1);
  });
});

// How tall each solid thing is, metres (dev/specs.md, "Trackside" and the objects' entries).
const tall = (c: (typeof COLLIDERS)[number]): number =>
  (SOLIDS.garageWalls as readonly unknown[]).includes(c)
    ? 6
    : (SOLIDS.bays as readonly unknown[]).includes(c)
      ? 4
      : c === SOLIDS.tower
        ? 12.4
        : c === SOLIDS.grandstand
          ? 7.5
          : c === SOLIDS.careerTower
            ? 24.6
            : 9.5;
const gap = (c: (typeof COLLIDERS)[number], x: number, z: number) =>
  c.kind === 'circle'
    ? Math.hypot(x - c.x, z - c.z) - c.r
    : Math.hypot(
        Math.max(Math.abs(x - c.x) - c.halfX, 0),
        Math.max(Math.abs(z - c.z) - c.halfZ, 0),
      );

/** The view's bearing and pitch, radians. */
const view = (d: Director) => {
  const [dx, dy, dz] = d.target.map((v, i) => v - d.position[i]!) as [number, number, number];
  return [Math.atan2(dx, dz), Math.atan2(dy, Math.hypot(dx, dz))] as const;
};

describe('leaving and returning to the landing', () => {
  const grid: ChaseSubject = { ...GRID_POSE, speed: 0 };
  const rest = landingStation({ aspect: WIDE });
  const places = [
    ['career', station({ space: 'career', stop: null })],
    ['projects', station({ space: 'projects', project: null })],
    ['contact', station({ space: 'contact' })],
  ] as const;
  /** A director at rest at `from`. */
  const restingAt = (from: Station) => {
    const d = createDirector();
    run(d, grid, from, 0.1);
    return d;
  };

  for (const [space, place] of places) {
    it(`flies from the landing to ${space} in its time, clear of everything, and back`, () => {
      for (const [a, b, move] of [
        [rest, place, moveBetween('landing', space)!],
        [place, rest, moveBetween(space, 'landing')!],
      ] as const) {
        const d = restingAt(a);
        startMove(d, move);
        let before = [...d.position];
        let [yaw, pitch] = view(d);
        let t = 0;
        while (d.move.active) {
          stepDirector(d, grid, b, WIDE, DT, false, CAR.maxSpeed);
          t += DT;
          const [x, y, z] = d.position;
          const at = `${space} at ${t.toFixed(2)} s`;
          // The longest move, 120 m across the infield and 22 m up, peaks near 1.6 m a frame.
          expect(Math.hypot(...d.position.map((v, i) => v - before[i]!))).toBeLessThan(2);
          expect(y).toBeGreaterThan(0.5);
          for (const c of COLLIDERS) {
            if (y < tall(c) + 1) expect(gap(c, x, z), at).toBeGreaterThan(1);
          }
          // Never low over the car on the grid.
          expect(Math.hypot(x - grid.x, y - 0.5, z - grid.z), at).toBeGreaterThan(5.5);
          // The view turns at an even, easy rate: at most 1.5° a frame at 60 frames a second.
          const [nextYaw, nextPitch] = view(d);
          const turn = Math.hypot(
            wrapAngle(nextYaw - yaw) * Math.cos(nextPitch),
            nextPitch - pitch,
          );
          expect(turn, at).toBeLessThan((1.5 * Math.PI) / 180);
          [yaw, pitch] = [nextYaw, nextPitch];
          before = [...d.position];
        }
        expect(t).toBeCloseTo(move.seconds, 1);
        near(d.position, b.position, 6);
        near(d.target, b.target, 6);
      }
    });
  }

  it('lifts into the chase camera behind the car when Drive is chosen, in 1.2 s', () => {
    const d = createDirector();
    run(d, grid, rest, 0.1);
    startMove(d, moveBetween('landing', 'drive')!);
    run(d, grid, null, 1.2);
    expect(d.move.active).toBe(false);
    const chase = createDirector();
    run(chase, grid, null, 0.1);
    near(d.position, chase.position, 2);
  });
});
