import { describe, expect, it } from 'vitest';
import { CAR } from './car.ts';
import { HOME, formatRoute, type Known, type Route } from './route.ts';
import { advance, createSim } from './sim.ts';
import {
  BAY_COUNT,
  BOUNDS,
  COLLIDERS,
  GARAGE,
  SOLIDS,
  WORLD,
  bayPlacement,
  boxFor,
  boxIndexFor,
  routeForBox,
  zoneAt,
  zoneIndexAt,
  FLOODLIGHT,
  GRANDSTAND,
  GANTRY,
  GRID_POSE,
  PADDOCK,
  PAVED,
  PLACE_BOXES,
  ZONE_RADIUS,
  bayAngle,
  onPaved,
  surfaceAt,
} from './layout.ts';
import { TRACK, TRACK_HALF_WIDTH, nearestOnTrack, poseAt } from './track.ts';

const nearest = () => ({ index: 0, distance: 0, along: 0 });

describe('the ground', () => {
  it('is tarmac on the grid, on the track and on the pads, and grass elsewhere', () => {
    expect(surfaceAt(GRID_POSE.x, GRID_POSE.z)).toBe('tarmac');
    expect(surfaceAt(0, 0)).toBe('grass');
    expect(surfaceAt(PAVED.pad.x, PAVED.pad.z)).toBe('tarmac');
    expect(surfaceAt(PAVED.towerPad.x, PAVED.towerPad.z)).toBe('tarmac');
    expect(surfaceAt(86, -3)).toBe('tarmac');
    expect(surfaceAt(-110, -90)).toBe('grass');
  });

  it('is tarmac up to the edge of the ribbon and grass just past it', () => {
    // Down the main straight, on the side away from the apron. The lap runs toward −Z here, so
    // that side, the car's left, is toward −X.
    const p = poseAt(30, { x: 0, z: 0, heading: 0 });
    const leftX = Math.cos(p.heading);
    const leftZ = -Math.sin(p.heading);
    const at = (off: number) => surfaceAt(p.x + leftX * off, p.z + leftZ * off);
    expect(leftX).toBeLessThan(-0.9);
    expect(at(TRACK_HALF_WIDTH - 0.3)).toBe('tarmac');
    expect(at(TRACK_HALF_WIDTH + 0.3)).toBe('grass');
  });

  it('keeps the track and every paved shape inside the boundary', () => {
    for (let i = 0; i < TRACK.count; i++) {
      const x = TRACK.xz[i * 2]!;
      const z = TRACK.xz[i * 2 + 1]!;
      expect(x - TRACK_HALF_WIDTH).toBeGreaterThan(BOUNDS.minX + 2 * CAR.radius);
      expect(x + TRACK_HALF_WIDTH).toBeLessThan(BOUNDS.maxX - 2 * CAR.radius);
      expect(z - TRACK_HALF_WIDTH).toBeGreaterThan(BOUNDS.minZ + 2 * CAR.radius);
      expect(z + TRACK_HALF_WIDTH).toBeLessThan(BOUNDS.maxZ - 2 * CAR.radius);
    }
    expect(PAVED.apron.maxX).toBeLessThan(BOUNDS.maxX);
  });

  it('keeps the round pads 6 m clear of the centre line, except where a link joins them', () => {
    const out = nearest();
    const links = [PAVED.link, PAVED.towerLink, PAVED.apron];
    const inLink = (x: number, z: number) =>
      links.some((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ);
    for (const circle of [PAVED.pad, PAVED.towerPad]) {
      for (let deg = 0; deg < 360; deg += 1) {
        const x = circle.x + circle.r * Math.cos((deg * Math.PI) / 180);
        const z = circle.z + circle.r * Math.sin((deg * Math.PI) / 180);
        if (inLink(x, z)) continue;
        expect(
          nearestOnTrack(x, z, out).distance,
          `${circle.x},${circle.z} at ${deg}°`,
        ).toBeGreaterThan(6);
      }
    }
  });

  it('joins each pad to the track by its link', () => {
    for (const link of [PAVED.link, PAVED.towerLink]) {
      const z = (link.minZ + link.maxZ) / 2;
      // Walking the middle of the link from end to end never leaves tarmac.
      for (let x = link.minX; x <= link.maxX; x += 0.5) expect(surfaceAt(x, z)).toBe('tarmac');
    }
    const out = nearest();
    expect(nearestOnTrack(PAVED.link.maxX, -28, out).distance).toBeLessThan(TRACK_HALF_WIDTH);
    expect(nearestOnTrack(PAVED.towerLink.minX, 12, out).distance).toBeLessThan(TRACK_HALF_WIDTH);
    expect(onPaved(PAVED.apron.minX + 0.1, 0)).toBe(true);
    expect(nearestOnTrack(PAVED.apron.minX, 0, out).distance).toBeLessThanOrEqual(TRACK_HALF_WIDTH);
  });
});

/** Whether a circle of radius `margin` at a point touches any collider. */
const overlaps = (x: number, z: number, margin: number) =>
  COLLIDERS.some((c) =>
    c.kind === 'circle'
      ? Math.hypot(x - c.x, z - c.z) < c.r + margin
      : Math.abs(x - c.x) < c.halfX + margin && Math.abs(z - c.z) < c.halfZ + margin,
  );

describe('the colliders', () => {
  it("are the garage's three walls, six bays, the tower, the grandstand and two gantry posts", () => {
    expect(COLLIDERS).toHaveLength(3 + BAY_COUNT + 1 + 1 + 2);
  });

  it('leave the whole racing line clear', () => {
    for (let i = 0; i < TRACK.count; i++) {
      // The car's circle anywhere within 4 m of the centre line touches nothing.
      const x = TRACK.xz[i * 2]!;
      const z = TRACK.xz[i * 2 + 1]!;
      expect(overlaps(x, z, 4 + CAR.radius), `sample ${i} at ${x}, ${z}`).toBe(false);
    }
  });

  it('leave the grid clear', () => {
    expect(overlaps(GRID_POSE.x, GRID_POSE.z, CAR.radius + 3)).toBe(false);
  });

  it('put the bays in an arc on the paddock pad, 25° apart', () => {
    for (let i = 0; i < BAY_COUNT; i++) {
      const c = SOLIDS.bays[i]!;
      expect(Math.hypot(c.x - PADDOCK.x, c.z - PADDOCK.z)).toBeCloseTo(21.5, 5);
      expect(onPaved(c.x, c.z)).toBe(true);
    }
    expect(bayAngle(1) - bayAngle(0)).toBeCloseTo((25 * Math.PI) / 180, 10);
    // Bay 0 is toward −X and +Z of the middle; bay 5 toward −X and −Z.
    expect(Math.cos(bayAngle(0))).toBeLessThan(0);
    expect(Math.sin(bayAngle(0))).toBeGreaterThan(0);
    expect(Math.sin(bayAngle(5))).toBeLessThan(0);
  });
});

describe('the place boxes', () => {
  it('are where the specs put them: garage, paddock, six bays, tower', () => {
    expect(PLACE_BOXES.map((b) => b.place)).toEqual([
      'career',
      'projects',
      ...Array<string>(BAY_COUNT).fill('bay'),
      'contact',
    ]);
    // Inside the garage, 5 m in from its opening, facing out of it (−X).
    expect(PLACE_BOXES[0]).toMatchObject({ x: 102, z: -3, heading: -Math.PI / 2 });
    expect(PLACE_BOXES[1]).toMatchObject({ x: 18, z: -28, heading: -Math.PI / 2 });
    // East of the tower, facing away from it (+X).
    expect(PLACE_BOXES.at(-1)).toMatchObject({ x: -63, z: 12, heading: Math.PI / 2 });
  });

  it('put each bay box 13.5 m out from the middle, facing back toward it', () => {
    for (let i = 0; i < BAY_COUNT; i++) {
      const b = PLACE_BOXES[2 + i]!;
      expect(b.bay).toBe(i);
      const dx = b.x - PADDOCK.x;
      const dz = b.z - PADDOCK.z;
      expect(Math.hypot(dx, dz)).toBeCloseTo(13.5, 5);
      // Heading 0 faces +Z and grows toward +X, so facing is (sin h, cos h).
      expect(Math.sin(b.heading) * dx + Math.cos(b.heading) * dz).toBeCloseTo(-13.5, 5);
    }
  });

  it('keep the bay boxes at least 5.5 m apart', () => {
    for (let i = 2; i < 2 + BAY_COUNT - 1; i++) {
      const a = PLACE_BOXES[i]!;
      const b = PLACE_BOXES[i + 1]!;
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(5.5);
    }
  });

  it('are wholly on tarmac and clear of every solid thing', () => {
    for (const b of PLACE_BOXES) {
      for (const [dx, dz] of [
        [0, 0],
        [ZONE_RADIUS, ZONE_RADIUS],
        [ZONE_RADIUS, -ZONE_RADIUS],
        [-ZONE_RADIUS, ZONE_RADIUS],
        [-ZONE_RADIUS, -ZONE_RADIUS],
      ] as const) {
        expect(surfaceAt(b.x + dx, b.z + dz), `${b.place} ${b.bay ?? ''}`).toBe('tarmac');
      }
      expect(overlaps(b.x, b.z, CAR.radius)).toBe(false);
    }
  });
});

const KNOWN: Known = {
  stops: ['first', 'second'],
  projects: ['a', 'b', 'c', 'd', 'e', 'f'],
};
const ROUTES: readonly Route[] = [
  { space: 'career', stop: null },
  ...KNOWN.stops.map((stop): Route => ({ space: 'career', stop })),
  { space: 'projects', project: null },
  ...KNOWN.projects.map((project): Route => ({ space: 'projects', project })),
  { space: 'contact' },
];

describe('places and routes', () => {
  it('parks home on the grid and every other route in a box', () => {
    expect(boxFor(HOME, KNOWN)).toBe(GRID_POSE);
    expect(boxIndexFor(HOME, KNOWN)).toBe(-1);
    for (const route of ROUTES) expect(PLACE_BOXES).toContain(boxFor(route, KNOWN));
  });

  it('parks every career stop in the garage, and each project at its own bay', () => {
    expect(boxFor({ space: 'career', stop: 'second' }, KNOWN)).toBe(PLACE_BOXES[0]);
    KNOWN.projects.forEach((project, i) => {
      expect(boxFor({ space: 'projects', project }, KNOWN)).toMatchObject({ place: 'bay', bay: i });
    });
    // A project that is not known is the overview.
    expect(boxFor({ space: 'projects', project: 'gone' }, KNOWN)).toBe(PLACE_BOXES[1]);
  });

  it('finds the route of the box a car is parked in', () => {
    for (const route of ROUTES) {
      const box = boxFor(route, KNOWN);
      const zone = zoneAt(box.x, box.z, KNOWN);
      // A career stop's box is the garage's: it opens the career overview.
      const expected = route.space === 'career' ? { space: 'career', stop: null } : route;
      expect(zone && formatRoute(zone)).toBe(formatRoute(expected as Route));
    }
  });

  it('is in a zone only within its radius, and in no zone on the grid or the track', () => {
    const box = PLACE_BOXES[0]!;
    expect(zoneIndexAt(box.x + ZONE_RADIUS - 0.01, box.z)).toBe(0);
    expect(zoneIndexAt(box.x + ZONE_RADIUS + 0.01, box.z)).toBe(-1);
    expect(zoneAt(GRID_POSE.x, GRID_POSE.z, KNOWN)).toBeNull();
    for (let i = 0; i < TRACK.count; i++) {
      expect(zoneIndexAt(TRACK.xz[i * 2]!, TRACK.xz[i * 2 + 1]!)).toBe(-1);
    }
  });

  it('opens nothing at a bay with no project', () => {
    const four: Known = { stops: [], projects: ['a', 'b', 'c', 'd'] };
    expect(routeForBox(2 + 3, four)).toEqual({ space: 'projects', project: 'd' });
    expect(routeForBox(2 + 4, four)).toBeNull();
    expect(routeForBox(-1, four)).toBeNull();
  });

  it('stands each bay 21 m out, its open front turned to the middle of the paddock', () => {
    for (let i = 0; i < BAY_COUNT; i++) {
      const { position, rotationY } = bayPlacement(i);
      const dx = position[0] - PADDOCK.x;
      const dz = position[2] - PADDOCK.z;
      expect(Math.hypot(dx, dz)).toBeCloseTo(21, 5);
      expect(Math.sin(rotationY) * dx + Math.cos(rotationY) * dz).toBeCloseTo(-21, 5);
      // Its box is straight in front of it.
      const box = PLACE_BOXES[2 + i]!;
      expect(Math.hypot(box.x - position[0], box.z - position[2])).toBeCloseTo(7.5, 5);
    }
  });
});

/** Holds the throttle for a while, at 60 frames a second. */
function drive(throttle: number, seconds: number, sim: ReturnType<typeof createSim>): void {
  for (let t = 0; t < seconds; t += 1 / 60) advance(sim, { throttle, steer: 0 }, 1 / 60);
}

describe('the garage', () => {
  const opening = GARAGE.x - GARAGE.deep / 2;
  const back = GARAGE.x + GARAGE.deep / 2 - GARAGE.wall;

  it('is open to the apron: a car driven in flat out stops inside, clear of the walls', () => {
    const sim = createSim(WORLD, surfaceAt, { x: 78, z: GARAGE.z, heading: Math.PI / 2 });
    drive(1, 3, sim);
    expect(sim.state.x).toBeGreaterThan(opening + 5);
    expect(sim.state.x).toBeLessThanOrEqual(back - CAR.radius + 1e-6);
    expect(sim.state.z).toBeCloseTo(GARAGE.z, 3);
    expect(overlaps(sim.state.x, sim.state.z, CAR.radius - 1e-6)).toBe(false);
    // And it reverses out again.
    drive(-1, 5, sim);
    expect(sim.state.x).toBeLessThan(opening - 5);
  });

  it('keeps a car out through its side and back walls', () => {
    for (const [x, z, heading] of [
      [GARAGE.x, GARAGE.z - 20, 0],
      [GARAGE.x, GARAGE.z + 20, Math.PI],
    ] as const) {
      const sim = createSim(WORLD, surfaceAt, { x, z, heading });
      drive(1, 3, sim);
      expect(Math.abs(sim.state.z - GARAGE.z)).toBeGreaterThanOrEqual(
        GARAGE.wide / 2 + CAR.radius - 1e-6,
      );
    }
  });

  it('has a tarmac floor, and its box leaves room to drive away', () => {
    expect(surfaceAt(GARAGE.x, GARAGE.z)).toBe('tarmac');
    const box = PLACE_BOXES[0]!;
    const sim = createSim(WORLD, surfaceAt, box);
    drive(1, 2, sim);
    expect(sim.contact.touching).toBe(false);
    expect(sim.state.x).toBeLessThan(opening - 5);
  });
});

describe('the floodlight', () => {
  it('shines down from high on the grandstand side', () => {
    const [x, y, z] = FLOODLIGHT.from;
    // Mostly from above, so tops are lit more than walls.
    expect(y / Math.hypot(x, y, z)).toBeGreaterThan(0.7);
    // From the same quarter as the grandstand.
    expect(Math.sign(x)).toBe(Math.sign(GRANDSTAND.x));
    expect(Math.sign(z)).toBe(Math.sign(GRANDSTAND.z));
  });
});

describe('the gantry', () => {
  it('stands on the start line, its posts square to the track and clear of the tarmac', () => {
    expect(GANTRY.x).toBe(TRACK.xz[0]);
    expect(GANTRY.z).toBe(TRACK.xz[1]);
    const [a, b] = GANTRY.posts;
    const midX = (a.x + b.x) / 2;
    const midZ = (a.z + b.z) / 2;
    expect(midX).toBeCloseTo(GANTRY.x, 6);
    expect(midZ).toBeCloseTo(GANTRY.z, 6);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(13, 6);
    // Square to the track: the line between the posts is at right angles to the heading.
    const along = (b.x - a.x) * Math.sin(GANTRY.heading) + (b.z - a.z) * Math.cos(GANTRY.heading);
    expect(along).toBeCloseTo(0, 6);
    const out = nearest();
    for (const p of GANTRY.posts) {
      expect(nearestOnTrack(p.x, p.z, out).distance).toBeGreaterThan(TRACK_HALF_WIDTH + 0.5);
    }
  });
});
