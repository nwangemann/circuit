import { describe, expect, it } from 'vitest';
import {
  ANAMORPH,
  anamorphBars,
  anamorphFacing,
  misalignment,
  monogramSlats,
  monogramWidth,
} from './anamorph.ts';
import { CAR, wrapAngle, type CarInput } from './car.ts';
import { followTrack } from './driver.ts';
import { DRIVE, LANDING as LANDING_ROUTE, formatRoute, type Known, type Route } from './route.ts';
import { SIGN } from './layout.ts';
import { CAREER, SKILLS } from '../content/resume.ts';
import { CHASE } from './chase.ts';
import { GLYPH_ROWS, signHeight, signWidth } from './glyphs.ts';
import { boardSkills, wallLines } from './signs.ts';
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
  ARRIVAL,
  DOCK,
  FASCIA,
  FLOODLIGHT,
  NAME_WALL,
  NO_INSET,
  PANEL,
  STATION_FOV_DEG,
  TOWER,
  arrivalStation,
  landingStation,
  landingLean,
  landingCardInset,
  LANDING_LEAN,
  LANDING,
  GANTRY_LAMPS_HALF,
  GANTRY_LAMPS_Y,
  dockInset,
  panelInset,
  stationFor,
  type Station,
  type StationContext,
  type Vec3,
  GRANDSTAND,
  GANTRY,
  GRID_POSE,
  PADDOCK,
  PAVED,
  SPILL,
  WET,
  isWet,
  PLACE_BOXES,
  START_POSE,
  PADDOCK_AREA,
  PLACE_AREAS,
  areaIndexAt,
  openingBoxAt,
  bayAngle,
  onPaved,
  surfaceAt,
  APRON_ARROW,
  ARROW,
  TRACK_ARROW_PATH,
  BOOST_STRIPS,
  BOOST_PLACES,
  JUMP_PLACES,
  JUMP_RAMPS,
  YEAR_MARKS,
  yearMarkSize,
  yearMarkSpots,
  LEAVE,
  ARRIVE,
  arrivalDelay,
  moveBetween,
  rollStart,
  FINS,
  finSpots,
  TUNNEL,
  tunnelFrames,
  MONOGRAM_WORK,
  monogramSetup,
  GATE,
  GATE_HALF_SPAN,
  GATE_OPENING,
  gateLights,
  gateSpot,
  CAREER_TOWER,
  CAREER_TOWER_HEIGHT,
  towerSlabs,
  SKILL_WALL,
  SKILL_WALL_COLUMNS,
  SKILL_WALL_HEIGHT,
  skillWallSpot,
} from './layout.ts';
import { projectPoint } from './project.ts';
import {
  DESKTOP_VIEW,
  LANDSCAPE_VIEW,
  PHONE_VIEW,
  SIGHT_MINIMUM,
  chaseCameraAt,
  earnsItsPlace,
  sightline,
  type Work,
} from './sightline.ts';
import { turnPath } from './ribbon.ts';
import { TRACK, TRACK_HALF_WIDTH, nearestOnTrack, poseAt, trackLength } from './track.ts';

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
  it("are the garage's three walls, six bays, the tower, the grandstand, two gantry posts and the career tower", () => {
    expect(COLLIDERS).toHaveLength(3 + BAY_COUNT + 1 + 1 + 2 + 1);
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
    // The parking spot and a margin round it, 2.8 m each way from its centre.
    const reach = 2.8;
    for (const b of PLACE_BOXES) {
      for (const [dx, dz] of [
        [0, 0],
        [reach, reach],
        [reach, -reach],
        [-reach, reach],
        [-reach, -reach],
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
  it('parks Drive on the grid and every other route in a box', () => {
    expect(boxFor(DRIVE, KNOWN)).toBe(GRID_POSE);
    expect(boxIndexFor(DRIVE, KNOWN)).toBe(-1);
    expect(boxFor(LANDING_ROUTE, KNOWN)).toBe(GRID_POSE);
    expect(boxIndexFor(LANDING_ROUTE, KNOWN)).toBe(-1);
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

  it('opens a place anywhere in its area, and nothing on the grid, the track or the apron', () => {
    // Every corner of the garage's floor opens Career.
    for (const [x, z] of [
      [98, -11],
      [110, -11],
      [98, 5],
      [110, 5],
    ] as const)
      expect(zoneIndexAt(x, z)).toBe(0);
    // The tower's forecourt opens Contact, on any side of the tower.
    for (const [dx, dz] of [
      [10, 0],
      [-10, 0],
      [0, 10],
      [0, -10],
    ] as const) {
      expect(zoneIndexAt(PLACE_AREAS[2].shape.x + dx, PLACE_AREAS[2].shape.z + dz)).toBe(
        PLACE_BOXES.length - 1,
      );
    }
    expect(zoneAt(GRID_POSE.x, GRID_POSE.z, KNOWN)).toBeNull();
    expect(zoneIndexAt(90, -3)).toBe(-1);
    for (let i = 0; i < TRACK.count; i++) {
      expect(zoneIndexAt(TRACK.xz[i * 2]!, TRACK.xz[i * 2 + 1]!)).toBe(-1);
    }
  });

  it('keeps every area off the track, with room to stop beside it', () => {
    for (let x = BOUNDS.minX; x <= BOUNDS.maxX; x += 1) {
      for (let z = BOUNDS.minZ; z <= BOUNDS.maxZ; z += 1) {
        if (areaIndexAt(x, z) < 0) continue;
        const near = nearestOnTrack(x, z, { index: 0, distance: 0, along: 0 });
        expect(near.distance, `${x}, ${z}`).toBeGreaterThan(TRACK_HALF_WIDTH + 5);
      }
    }
  });

  it('opens the overview in the middle of the paddock and a bay elsewhere on the pad', () => {
    expect(zoneIndexAt(PADDOCK.x + PADDOCK_AREA.hub - 0.1, PADDOCK.z)).toBe(1);
    for (let i = 0; i < BAY_COUNT; i++) {
      const box = PLACE_BOXES[2 + i]!;
      expect(zoneIndexAt(box.x, box.z)).toBe(2 + i);
      // The bay in focus wins anywhere outside the middle.
      expect(zoneIndexAt(PADDOCK.x + 20, PADDOCK.z, i)).toBe(2 + i);
    }
    // Off the pad, nothing.
    expect(zoneIndexAt(PADDOCK.x, PADDOCK.z + PAVED.pad.r + 0.5)).toBe(-1);
  });

  it('opens the overview at a bay with no project', () => {
    const one: Known = { stops: [], projects: ['a'] };
    const box = PLACE_BOXES[3]!;
    expect(openingBoxAt(box.x, box.z, one)).toBe(1);
    expect(zoneAt(box.x, box.z, one)).toEqual({ space: 'projects', project: null });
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

describe('panelInset', () => {
  it('puts the panel at the side of a wide window and at the bottom of a narrow one', () => {
    expect(panelInset(1440, 900)).toEqual({ right: PANEL.sideWidthPx / 1440, bottom: 0 });
    expect(panelInset(800, 600).right).toBeCloseTo(PANEL.sideMaxFraction);
    expect(panelInset(390, 844)).toEqual({ right: 0, bottom: PANEL.sheetFraction });
    expect(panelInset(700, 500)).toEqual({ right: 0, bottom: PANEL.sheetFraction });
  });
});

describe('dockInset', () => {
  it("is the dock's height as a share of the window, within a limit", () => {
    expect(dockInset(720)).toBeCloseTo(DOCK.clearPx / 720, 10);
    expect(dockInset(1080)).toBeLessThan(dockInset(720));
    expect(dockInset(100)).toBe(DOCK.maxFraction);
    expect(dockInset(0)).toBe(DOCK.maxFraction);
  });
});

const ctxFor = (w: number, h: number, projectIndex = -1): StationContext => ({
  aspect: w / h,
  projectIndex,
  inset: panelInset(w, h),
  dock: dockInset(h),
});

/** How far outside a collider a point is; negative inside. */
const outside = (c: (typeof COLLIDERS)[number], x: number, z: number): number => {
  if (c.kind === 'circle') return Math.hypot(x - c.x, z - c.z) - c.r;
  const dx = Math.abs(x - c.x) - c.halfX;
  const dz = Math.abs(z - c.z) - c.halfZ;
  return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz);
};

const label = (route: Route, w: number, h: number) => `${formatRoute(route)} at ${w} × ${h}`;

/** Whether a point is inside the view with a 5 % margin, above `bottom` (a share of the height) and left of `right`. */
const inFree = (s: Station, aspect: number, p: Vec3, bottom = 0, right = 0): boolean => {
  const v = projectPoint(s.position, s.target, STATION_FOV_DEG, aspect, p);
  return v.ahead && v.x > -0.95 && v.x < 0.95 - 2 * right && v.y < 0.95 && v.y > -0.95 + 2 * bottom;
};

/** How far off the middle of a station's view a point on the ground is, radians. */
const offView = (s: Station, x: number, z: number): number => {
  const look = Math.atan2(s.target[0] - s.position[0], s.target[2] - s.position[2]);
  const to = Math.atan2(x - s.position[0], z - s.position[2]);
  return Math.abs(Math.atan2(Math.sin(to - look), Math.cos(to - look)));
};

describe('camera stations', () => {
  /** Sixteen windows, from a small phone to an ultra-wide monitor, as CSS pixels. */
  const WINDOWS: readonly (readonly [number, number])[] = [
    [320, 568],
    [360, 800],
    [375, 812],
    [390, 844],
    [430, 932],
    [568, 320],
    [812, 375],
    [932, 430],
    [768, 1024],
    [1024, 768],
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
    [2560, 1440],
    [3440, 1440],
  ];
  const STATION_ROUTES: readonly (readonly [Route, number])[] = [
    [DRIVE, -1],
    [{ space: 'career', stop: null }, -1],
    [{ space: 'career', stop: 'x' }, -1],
    [{ space: 'projects', project: null }, -1],
    ...Array.from(
      { length: BAY_COUNT },
      (_, i) => [{ space: 'projects', project: `p${i}` }, i] as const,
    ),
    [{ space: 'contact' }, -1],
  ];
  const each = (fn: (s: Station, route: Route, bay: number, w: number, h: number) => void) => {
    for (const [w, h] of WINDOWS) {
      for (const [route, bay] of STATION_ROUTES)
        fn(stationFor(route, ctxFor(w, h, bay)), route, bay, w, h);
    }
  };

  it('are finite and stand well back from their subject, at any window', () => {
    each((s, route, _bay, w, h) => {
      for (const v of [...s.position, ...s.target]) expect(Number.isFinite(v)).toBe(true);
      const d = Math.hypot(
        s.position[0] - s.focus[0],
        s.position[1] - s.focus[1],
        s.position[2] - s.focus[2],
      );
      expect(d, label(route, w, h)).toBeGreaterThan(10);
      expect(s.position[1]).toBeGreaterThan(1);
    });
  });

  it('stand inside the boundary', () => {
    each((s, route, _bay, w, h) => {
      const [x, , z] = s.position;
      expect(x, label(route, w, h)).toBeGreaterThan(BOUNDS.minX);
      expect(x, label(route, w, h)).toBeLessThan(BOUNDS.maxX);
      expect(z, label(route, w, h)).toBeGreaterThan(BOUNDS.minZ);
      expect(z, label(route, w, h)).toBeLessThan(BOUNDS.maxZ);
    });
  });

  it('stand at least 1.5 m outside every solid thing, or more than 8 m up', () => {
    each((s, route, _bay, w, h) => {
      const [x, y, z] = s.position;
      if (y > 8) return;
      for (const c of COLLIDERS) expect(outside(c, x, z), label(route, w, h)).toBeGreaterThan(1.5);
    });
  });

  it('have a clear line to their subject, past everything but its own building', () => {
    each((s, route, bay, w, h) => {
      const own: unknown[] =
        route.space === 'contact' ? [SOLIDS.tower] : bay >= 0 ? [SOLIDS.bays[bay]] : [];
      // A camera more than 8 m up looks over everything on the way down to its subject.
      if (s.position[1] > 8) return;
      // Up to just short of the subject's centre, which may lie on its own wall.
      for (let i = 0; i <= 196; i++) {
        const t = i / 200;
        const x = s.position[0] + (s.focus[0] - s.position[0]) * t;
        const z = s.position[2] + (s.focus[2] - s.position[2]) * t;
        for (const c of COLLIDERS) {
          if (own.includes(c)) continue;
          expect(outside(c, x, z), label(route, w, h)).toBeGreaterThan(0);
        }
      }
    });
  });

  it('keep the subject clear of a side panel by moving the camera sideways', () => {
    const side = { right: 0.3, bottom: 0 };
    const free = stationFor({ space: 'contact' }, { ...ctxFor(1280, 720), inset: NO_INSET });
    const open = stationFor({ space: 'contact' }, { ...ctxFor(1280, 720), inset: side });
    // Seen from +X the camera's right is −Z: camera and aim move that way together, so the
    // tower sits left of centre.
    expect(free.position[2]).toBe(TOWER.z);
    expect(open.position[2]).toBeLessThan(TOWER.z);
    expect(open.target[2]).toBeCloseTo(open.position[2]);
    expect(open.target[1]).toBe(open.focus[1]);
  });

  it('keep the subject clear of a bottom sheet by aiming lower', () => {
    const open = stationFor({ space: 'contact' }, ctxFor(375, 812));
    expect(open.target[1]).toBeLessThan(open.focus[1]);
    expect(open.position[2]).toBe(open.focus[2]);
  });

  it('give every project the same view of its own bay', () => {
    const c = ctxFor(1280, 720);
    const distances = Array.from({ length: BAY_COUNT }, (_, i) => {
      const s = stationFor({ space: 'projects', project: 'x' }, { ...c, projectIndex: i });
      const [bx, , bz] = bayPlacement(i).position;
      expect(s.focus[0]).toBeCloseTo(bx);
      expect(s.focus[2]).toBeCloseTo(bz);
      // Past the parked car's nose, on the paddock's side of it.
      const box = PLACE_BOXES[2 + i]!;
      const toCamera = Math.hypot(s.position[0] - bx, s.position[2] - bz);
      expect(toCamera).toBeGreaterThan(Math.hypot(box.x - bx, box.z - bz) + 1.8 + 2);
      return toCamera;
    });
    for (const d of distances) expect(d).toBeCloseTo(distances[0]!);
  });

  it('shows the whole name wall in the first view, above the dock, on a phone and a wide screen', () => {
    for (const [w, h] of [
      [375, 812],
      [1280, 720],
      [1920, 1080],
      [812, 375],
    ] as const) {
      const c = ctxFor(w, h);
      const s = stationFor(DRIVE, c);
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const corner: Vec3 = [
            NAME_WALL.x,
            NAME_WALL.y + (sy * NAME_WALL.height) / 2,
            NAME_WALL.z + (sz * NAME_WALL.width) / 2,
          ];
          expect(inFree(s, c.aspect, corner, c.dock), `${w} × ${h}`).toBe(true);
        }
      }
      // The car, nose-on in the middle, is in view too, and the camera stands outside the garage.
      expect(inFree(s, c.aspect, [START_POSE.x, 0.6, START_POSE.z], c.dock)).toBe(true);
      expect(s.position[0]).toBeLessThan(GARAGE.x - GARAGE.deep / 2);
      expect(s.position[2]).toBe(GARAGE.z);
    }
  });

  it('rests the landing behind the car on the grid: finite, in bounds, clear of solid things', () => {
    for (const [w, h] of WINDOWS) {
      const s = landingStation(ctxFor(w, h));
      const [x, y, z] = s.position;
      for (const v of [...s.position, ...s.target, ...s.focus]) {
        expect(Number.isFinite(v)).toBe(true);
      }
      expect(y, `${w} × ${h}`).toBeGreaterThan(1);
      expect(x).toBeGreaterThan(BOUNDS.minX);
      expect(x).toBeLessThan(BOUNDS.maxX);
      expect(z).toBeGreaterThan(BOUNDS.minZ);
      expect(z).toBeLessThan(BOUNDS.maxZ);
      for (const c of COLLIDERS) expect(outside(c, x, z), `${w} × ${h}`).toBeGreaterThan(1.5);
      // On the tarmac of the straight, behind the car, looking the way the car faces.
      expect(nearestOnTrack(x, z, nearest()).distance).toBeLessThan(TRACK_HALF_WIDTH);
      expect(z - GRID_POSE.z).toBeGreaterThan(4.4);
      expect(s.target[2]).toBeLessThan(GANTRY.z);
      // Its line to the lamps passes between the posts.
      for (let i = 0; i <= 200; i++) {
        const t = i / 200;
        const px = x + (s.focus[0] - x) * t;
        const pz = z + (s.focus[2] - z) * t;
        for (const c of COLLIDERS) expect(outside(c, px, pz)).toBeGreaterThan(0);
      }
    }
  });

  it('shows the car, the seven lamps and the whole name on the landing, at every window', () => {
    // The widest name the sign is checked for: two lines, the longer of nine letters.
    const lines = ['XXXXXX', 'XXXXXXXXX'];
    const halfName = signWidth(lines) / 2;
    const nameTop = SIGN.baseY + signHeight(lines);
    const across = [Math.cos(GANTRY.heading), -Math.sin(GANTRY.heading)] as const;
    for (const [w, h] of [...WINDOWS, [460, 1000], [1600, 900]] as const) {
      const c = ctxFor(w, h);
      const s = landingStation(c);
      const seen = (p: Vec3) => expect(inFree(s, c.aspect, p), `${w} × ${h}: ${p}`).toBe(true);
      // The car (it reaches about 2.2 m from its centre and 1 m to each side): its corners and top.
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          seen([GRID_POSE.x + sx * 1, 0, GRID_POSE.z + sz * 2.2]);
        }
      }
      seen([GRID_POSE.x, 1.1, GRID_POSE.z]);
      // The row of lamps, end to end.
      for (const side of [-1, 1]) {
        seen([
          GANTRY.x + side * across[0] * (GANTRY_LAMPS_HALF + 0.3),
          GANTRY_LAMPS_Y,
          GANTRY.z + side * across[1] * (GANTRY_LAMPS_HALF + 0.3),
        ]);
      }
      // The name: the four corners of its box.
      for (const sx of [-1, 1]) {
        seen([SIGN.x + sx * halfName, SIGN.baseY, SIGN.z]);
        seen([SIGN.x + sx * halfName, nameTop, SIGN.z]);
      }
    }
  });

  it('stands square behind the car on a phone, and to its left on a wide window', () => {
    const phone = landingStation(ctxFor(375, 812));
    const wide = landingStation(ctxFor(1280, 720));
    expect(phone.position[0]).toBe(GRID_POSE.x + LANDING.narrow.side);
    expect(LANDING.narrow.side).toBe(0);
    expect(wide.position[0]).toBeLessThan(GRID_POSE.x - 1);
    expect(phone.position[1]).toBeGreaterThan(wide.position[1]);
    expect(landingStation(ctxFor(812, 375)).position).toEqual(wide.position);
  });

  it('keeps the car above the title card on a tall window', () => {
    // The card takes the lower third of a tall window; its soft edge reaches a little higher.
    for (const [w, h] of WINDOWS.filter(([cw, ch]) => cw / ch <= LANDING.narrowAt)) {
      const c = ctxFor(w, h);
      const s = landingStation(c);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const p: Vec3 = [GRID_POSE.x + sx * 1, 0, GRID_POSE.z + sz * 2.2];
          expect(inFree(s, c.aspect, p, 0.33), `${w} × ${h}`).toBe(true);
        }
      }
    }
  });

  it('leans the landing toward each destination, with the eye within a metre', () => {
    for (const [w, h] of [...WINDOWS, [460, 1000], [1600, 900]] as const) {
      const c = ctxFor(w, h);
      const rest = landingStation(c);
      expect(landingLean(c, null)).toEqual(rest);
      for (const space of ['drive', 'career', 'projects', 'contact'] as const) {
        const s = landingLean(c, space);
        const where = `${space} at ${w} × ${h}`;
        const moved = Math.hypot(...s.position.map((v, i) => v - rest.position[i]!));
        expect(moved, where).toBeGreaterThan(0.1);
        expect(moved, where).toBeLessThanOrEqual(1);
        expect(s.focus).toEqual(rest.focus);
        // Still on the straight's tarmac, clear of solid things, and the car still in view.
        const [x, , z] = s.position;
        expect(nearestOnTrack(x, z, nearest()).distance).toBeLessThan(TRACK_HALF_WIDTH);
        for (const col of COLLIDERS) expect(outside(col, x, z)).toBeGreaterThan(1.5);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const p: Vec3 = [GRID_POSE.x + sx * 1, 0, GRID_POSE.z + sz * 2.2];
            expect(inFree(s, c.aspect, p), where).toBe(true);
          }
        }
        if (space === 'drive') {
          // It leans in: forward up the straight and a little lower, looking where it looked.
          expect(s.position[2]).toBeLessThan(rest.position[2]);
          expect(s.position[1]).toBeLessThan(rest.position[1]);
          expect(s.target).toEqual(rest.target);
          continue;
        }
        if (space !== 'career') {
          // Projects and Contact do not turn: the eye only rises, looking where it looked.
          expect(s.position[0]).toBe(rest.position[0]);
          expect(s.position[2]).toBe(rest.position[2]);
          expect(s.position[1]).toBeCloseTo(rest.position[1] + LANDING_LEAN.rise, 9);
          expect(s.target).toEqual(rest.target);
          continue;
        }
        // It turns toward the place: the place is nearer the middle of the view than at rest.
        const [ax, az] = LANDING_LEAN.toward[space];
        expect(offView(s, ax, az), where).toBeLessThan(offView(rest, ax, az));
      }
    }
    // On a wide window a lean toward the garage never takes the car further under the card.
    for (const [w, h] of [
      [1280, 720],
      [812, 375],
      [1024, 768],
      [1920, 1080],
    ] as const) {
      const c = ctxFor(w, h);
      const card = landingCardInset(w, h);
      expect(card, `${w} × ${h}`).toBeGreaterThan(0);
      const left = (s: Station) =>
        Math.min(
          ...[-1, 1].flatMap((sx) =>
            [-1, 1].map(
              (sz) =>
                projectPoint(s.position, s.target, STATION_FOV_DEG, c.aspect, [
                  GRID_POSE.x + sx,
                  0,
                  GRID_POSE.z + sz * 2.2,
                ]).x,
            ),
          ),
        );
      const rest = left(landingStation(c));
      const leaned = left(landingLean(c, 'career', card));
      expect(leaned, `${w} × ${h}`).toBeGreaterThanOrEqual(Math.min(rest, -1 + 2 * card) - 0.12);
    }
    expect(landingCardInset(375, 812)).toBe(0);
    // The garage is to the right of the straight: the lean steps that way.
    const c = ctxFor(1280, 720);
    expect(landingLean(c, 'career').position[0]).toBeGreaterThan(landingStation(c).position[0]);
  });

  it('starts the arrival high over the apron, inside the boundary, with the garage in view', () => {
    for (const [w, h] of [
      [375, 812],
      [1280, 720],
      [812, 375],
      [3440, 1440],
    ] as const) {
      const c = ctxFor(w, h);
      const s = arrivalStation(c);
      const vista = stationFor(DRIVE, c);
      expect(s.position[1]).toBe(ARRIVAL.up);
      expect(s.position[0]).toBeGreaterThan(BOUNDS.minX);
      expect(s.position[0]).toBeLessThan(vista.position[0]);
      // Square on to the garage, as the first view is, so the way down is a straight descent.
      expect(s.position[2]).toBe(vista.position[2]);
      // The car and the middle of the opening are in the picture; on a wide window so are the
      // two front corners of the garage's floor (an upright phone is too narrow for 18 m).
      const points: Vec3[] = [
        [START_POSE.x, 0.5, START_POSE.z],
        [GARAGE.x - GARAGE.deep / 2, 0, GARAGE.z],
      ];
      if (c.aspect >= 1) {
        points.push(
          [GARAGE.x - GARAGE.deep / 2, 0, GARAGE.z - GARAGE.wide / 2],
          [GARAGE.x - GARAGE.deep / 2, 0, GARAGE.z + GARAGE.wide / 2],
        );
      }
      for (const p of points) expect(inFree(s, c.aspect, p), `${w} × ${h} ${p}`).toBe(true);
    }
  });

  it('shows the car, the screen and the start lamps as one picture at a career stop', () => {
    for (const [w, h] of [
      [375, 812],
      [1280, 720],
      [812, 375],
    ] as const) {
      const c = ctxFor(w, h);
      for (const stop of [null, 'x']) {
        const s = stationFor({ space: 'career', stop }, c);
        const points: Vec3[] = [
          [START_POSE.x, 0.3, START_POSE.z],
          [NAME_WALL.x, 1.95, NAME_WALL.z],
          [FASCIA.x, FASCIA.y, FASCIA.z - FASCIA.lampSpan / 2],
          [FASCIA.x, FASCIA.y, FASCIA.z + FASCIA.lampSpan / 2],
        ];
        for (const p of points) {
          expect(
            inFree(s, c.aspect, p, c.inset.bottom, c.inset.right),
            `${stop} ${w} × ${h} ${p}`,
          ).toBe(true);
        }
      }
    }
  });
});

describe('the direction arrows', () => {
  const { from, ...turn } = APRON_ARROW;
  const apron = turnPath(from, turn, 10);
  const near = { index: 0, distance: 0, along: 0 };

  it('paints the turn on the apron, from the garage opening, ending the way the lap runs', () => {
    // Every point, with the shaft and head either side, is on the apron and off the track.
    for (const p of apron) {
      expect(onPaved(p.x, p.z)).toBe(true);
      expect(nearestOnTrack(p.x, p.z, near).distance).toBeGreaterThan(
        TRACK_HALF_WIDTH + ARROW.headHalfWidth,
      );
    }
    expect(from.x).toBeLessThan(GARAGE.x - GARAGE.deep / 2);
    // It ends pointing down the main straight beside it.
    const [a, b] = [apron.at(-2)!, apron.at(-1)!];
    const heading = Math.atan2(b.x - a.x, b.z - a.z);
    const track = TRACK.heading[nearestOnTrack(b.x, b.z, near).index]!;
    expect(Math.cos(heading - track)).toBeGreaterThan(0.99);
  });

  it('paints the track arrow on the centre line, pointing the way the lap is driven', () => {
    const [a, b] = [TRACK_ARROW_PATH[0]!, TRACK_ARROW_PATH[1]!];
    for (const p of [a, b]) expect(nearestOnTrack(p.x, p.z, near).distance).toBeLessThan(0.3);
    const heading = Math.atan2(b.x - a.x, b.z - a.z);
    const track = TRACK.heading[nearestOnTrack(b.x, b.z, near).index]!;
    expect(Math.cos(heading - track)).toBeGreaterThan(0.99);
    // It is beside the apron, which the car comes out onto.
    expect(b.z).toBeGreaterThan(PAVED.apron.minZ);
    expect(a.z).toBeLessThan(PAVED.apron.maxZ);
  });
});

describe('the wet ground', () => {
  it('is the grid, the start line, the apron and the garage floor', () => {
    expect(isWet(GRID_POSE.x, GRID_POSE.z)).toBe(true);
    expect(isWet(GANTRY.x, GANTRY.z)).toBe(true);
    expect(isWet(START_POSE.x, START_POSE.z)).toBe(true);
    expect(isWet(86, 0)).toBe(true);
  });
  it('is every place and its link', () => {
    expect(isWet(PAVED.pad.x, PAVED.pad.z)).toBe(true);
    expect(isWet(PAVED.towerPad.x, PAVED.towerPad.z)).toBe(true);
    expect(isWet(53, -28)).toBe(true);
    expect(isWet(-85, 12)).toBe(true);
    expect(WET.paved).toEqual(Object.values(PAVED));
  });
  it('is the whole lap, edge to edge, and no grass', () => {
    const pose = { x: 0, z: 0, heading: 0 };
    for (let s = 0; s < trackLength; s += 5) {
      poseAt(s, pose);
      // The car's left at heading h is (cos h, −sin h).
      const lx = Math.cos(pose.heading);
      const lz = -Math.sin(pose.heading);
      for (const across of [-TRACK_HALF_WIDTH + 0.3, 0, TRACK_HALF_WIDTH - 0.3]) {
        expect(isWet(pose.x + lx * across, pose.z + lz * across)).toBe(true);
      }
    }
    expect(isWet(0, 0)).toBe(false);
    expect(isWet(-110, -90)).toBe(false);
    expect(isWet(BOUNDS.maxX - 2, BOUNDS.maxZ - 2)).toBe(false);
  });
});

describe("the garage's light on the apron", () => {
  it('starts at the opening and stays on the apron', () => {
    expect(SPILL.x).toBe(PAVED.apron.maxX);
    expect(SPILL.x - SPILL.reach).toBeGreaterThan(PAVED.apron.minX);
    expect(SPILL.minZ - SPILL.spread).toBeGreaterThan(PAVED.apron.minZ);
    expect(SPILL.maxZ + SPILL.spread).toBeLessThan(PAVED.apron.maxZ);
  });
});

describe('leaving and returning', () => {
  it('times each move off the landing calmly, and each move back in 2 s', () => {
    expect(moveBetween('landing', 'drive')).toEqual({ seconds: 1.2, arc: 0 });
    expect(moveBetween('landing', 'career')?.seconds).toBe(2.6);
    expect(moveBetween('landing', 'projects')?.seconds).toBe(2.6);
    expect(moveBetween('landing', 'contact')?.seconds).toBe(3);
    for (const from of ['drive', 'career', 'projects', 'contact'] as const) {
      expect(moveBetween(from, 'landing')?.seconds).toBe(LEAVE.back);
    }
    // Coming back from a place arcs as going there did; from driving, high.
    expect(moveBetween('contact', 'landing')?.arc).toBe(LEAVE.contact.arc);
    expect(moveBetween('drive', 'landing')?.arc).toBe(LEAVE.driveArc);
    // Coming back from the garage bends the same way round: to the other side of its own way.
    expect(moveBetween('career', 'landing')?.side).toBe(-LEAVE.career.side);
    expect(moveBetween('contact', 'landing')?.side).toBe(0);
  });

  it('arcs higher the further the move crosses: garage, then paddock, then tower', () => {
    expect(LEAVE.career.arc).toBeLessThan(LEAVE.projects.arc);
    expect(LEAVE.projects.arc).toBeLessThan(LEAVE.contact.arc);
  });

  it('leaves moves between places, and staying put, to the springs', () => {
    expect(moveBetween('career', 'projects')).toBeNull();
    expect(moveBetween('drive', 'contact')).toBeNull();
    expect(moveBetween('landing', 'landing')).toBeNull();
    expect(moveBetween('career', 'career')).toBeNull();
  });

  it('starts the roll out on the apron, in front of the opening, facing out of the garage', () => {
    const box = PLACE_BOXES[0]!;
    const from = rollStart();
    expect(Math.hypot(from.x - box.x, from.z - box.z)).toBeCloseTo(LEAVE.roll, 9);
    expect(from.heading).toBe(box.heading);
    // Outside the opening, straight out from the box, on the apron.
    expect(from.x).toBeLessThan(GARAGE.x - GARAGE.deep / 2);
    expect(from.z).toBeCloseTo(box.z, 9);
    expect(surfaceAt(from.x, from.z)).not.toBe('grass');
    for (const c of COLLIDERS) expect(outside(c, from.x, from.z)).toBeGreaterThan(1.5);
  });
});

describe('arrivalDelay', () => {
  it('raises the card 0.6 s before the move back lands', () => {
    for (const from of ['drive', 'career', 'projects', 'contact'] as const)
      expect(arrivalDelay(from, 'landing', 0)).toBeCloseTo(LEAVE.back - ARRIVE.card);
    expect(arrivalDelay('career', 'landing', 0)).toBeCloseTo(1.4);
  });

  it("fades a place's panel in 0.5 s before the move to it ends", () => {
    expect(arrivalDelay('landing', 'career', 0)).toBeCloseTo(2.1);
    expect(arrivalDelay('landing', 'projects', 0)).toBeCloseTo(2.1);
    expect(arrivalDelay('landing', 'contact', 0)).toBeCloseTo(2.5);
  });

  it('counts the time already passed, and waits for nothing once it is over', () => {
    expect(arrivalDelay('landing', 'contact', 1)).toBeCloseTo(1.5);
    expect(arrivalDelay('landing', 'contact', 2.5)).toBeNull();
    expect(arrivalDelay('career', 'landing', 3)).toBeNull();
  });

  it('waits for nothing without a crossing, or for Drive', () => {
    expect(arrivalDelay('landing', 'drive', 0)).toBeNull();
    expect(arrivalDelay('career', 'projects', 0)).toBeNull();
    expect(arrivalDelay('drive', 'career', 0)).toBeNull();
    expect(arrivalDelay('landing', 'landing', 0)).toBeNull();
  });
});

describe('the gate', () => {
  const gate = gateSpot();
  const near = { index: 0, distance: 0, along: 0 };

  it('stands across the track 9 m before the start line, behind the grid slot', () => {
    nearestOnTrack(gate.x, gate.z, near);
    expect(near.distance).toBeLessThan(0.3);
    expect(trackLength - near.along).toBeCloseTo(GATE.beforeLine, 0);
    // The car on the grid faces −Z: the gate is behind its nose and ahead of the chase camera.
    expect(gate.z).toBeGreaterThan(GRID_POSE.z);
    expect(gate.z).toBeLessThan(GRID_POSE.z + 8.5);
  });

  it('keeps each leg on grass, 2 m clear of the tarmac', () => {
    for (const leg of gate.legs) {
      nearestOnTrack(leg.x, leg.z, near);
      // To the leg's nearest face, from the tarmac's edge.
      const gap = near.distance - GATE.leg / 2 - TRACK_HALF_WIDTH;
      expect(gap).toBeGreaterThanOrEqual(GATE.clear - 0.05);
      expect(onPaved(leg.x, leg.z)).toBe(false);
      expect(surfaceAt(leg.x, leg.z)).toBe('grass');
    }
    const [a, b] = gate.legs;
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(2 * GATE_HALF_SPAN, 5);
  });

  it('stands its legs square to the track, the left one on the left', () => {
    const [left, right] = gate.legs;
    // Along the track: (sin h, cos h). The legs' line has no part along it.
    const along =
      (left.x - right.x) * Math.sin(gate.heading) + (left.z - right.z) * Math.cos(gate.heading);
    expect(along).toBeCloseTo(0, 5);
    expect(
      (left.x - gate.x) * Math.cos(gate.heading) - (left.z - gate.z) * Math.sin(gate.heading),
    ).toBeGreaterThan(0);
    expect(Math.cos(gate.facing - gate.heading)).toBeCloseTo(-1, 5);
  });

  it('is not solid, and no solid thing stands in a leg or in the opening', () => {
    expect(Object.keys(SOLIDS)).not.toContain('gates');
    for (const p of [gate, ...gate.legs]) {
      for (const c of COLLIDERS) {
        const gap =
          c.kind === 'circle'
            ? Math.hypot(p.x - c.x, p.z - c.z) - c.r
            : Math.hypot(
                Math.max(0, Math.abs(p.x - c.x) - c.halfX),
                Math.max(0, Math.abs(p.z - c.z) - c.halfZ),
              );
        expect(gap).toBeGreaterThan(3);
      }
    }
  });

  it('leaves room over the road, above the gantry lamps', () => {
    expect(GATE_OPENING.width).toBe(15);
    expect(GATE_OPENING.height).toBe(9);
    expect(GATE_OPENING.height).toBeGreaterThan(GANTRY_LAMPS_Y);
  });

  it('runs the spirals along the lintel and down the legs, clear of the opening and the ground', () => {
    const lights = gateLights();
    expect(lights.length).toBeGreaterThan(150);
    expect(GATE.spiralY).toBeGreaterThan(GATE_OPENING.height);
    expect(GATE.spiralY).toBeLessThan(GATE.height);
    for (const cell of lights) {
      expect(cell.y - cell.size / 2).toBeGreaterThan(0);
      const overRoad = Math.abs(cell.x) - cell.size / 2 < GATE_OPENING.width / 2;
      if (overRoad) expect(cell.y - cell.size / 2).toBeGreaterThanOrEqual(GATE_OPENING.height);
    }
    // Across the lintel and down both legs, inside the frame's height.
    expect(Math.max(...lights.map((c) => c.y))).toBeLessThan(GATE.height + 0.5);
    expect(Math.min(...lights.map((c) => c.y))).toBeLessThan(GATE_OPENING.height / 2);
    expect(Math.max(...lights.map((c) => Math.abs(c.x)))).toBeGreaterThan(GATE_HALF_SPAN);
  });

  it('shows long and large to the chase camera, with the road clear through it', () => {
    const work: Work = {
      x: gate.x,
      z: gate.z,
      baseY: 0,
      height: GATE.height,
      width: 2 * GATE_HALF_SPAN + GATE.leg,
      facing: gate.facing,
      opening: GATE_OPENING,
    };
    for (const [view, minimum] of [
      [DESKTOP_VIEW, SIGHT_MINIMUM.desktop],
      [PHONE_VIEW, SIGHT_MINIMUM.phone],
      [LANDSCAPE_VIEW, SIGHT_MINIMUM.landscape],
    ] as const) {
      const sight = sightline(work, view);
      expect(earnsItsPlace(sight, minimum)).toBe(true);
    }
  });
});

describe('the anamorphic monogram', () => {
  const setup = monogramSetup();
  const slats = monogramSlats('NW', MONOGRAM_WORK.height);
  const bars = anamorphBars(slats, setup);
  const near = { index: 0, distance: 0, along: 0 };

  it('is read from the chase camera on the top straight, looking at the north-west corner', () => {
    nearestOnTrack(setup.eye[0], setup.eye[2], near);
    // The camera trails the car, so it is a little before `at` and near the centre line.
    expect(near.along / trackLength).toBeGreaterThan(MONOGRAM_WORK.at - 0.03);
    expect(near.along / trackLength).toBeLessThan(MONOGRAM_WORK.at);
    expect(setup.foot.x).toBeLessThan(-60);
    expect(setup.foot.z).toBeLessThan(-20);
    expect(Math.hypot(setup.foot.x - setup.eye[0], setup.foot.z - setup.eye[2])).toBeCloseTo(
      MONOGRAM_WORK.distance,
      5,
    );
  });

  it('hangs every bar over grass, clear of the tarmac, the ground and the boundary', () => {
    expect(bars.length).toBeGreaterThan(50);
    for (const bar of bars) {
      const gap = nearestOnTrack(bar.x, bar.z, near).distance - TRACK_HALF_WIDTH;
      expect(gap).toBeGreaterThanOrEqual(MONOGRAM_WORK.clear);
      expect(onPaved(bar.x, bar.z)).toBe(false);
      expect(bar.y - bar.height / 2).toBeGreaterThan(2);
      expect(bar.x).toBeGreaterThan(BOUNDS.minX + 3);
      expect(bar.x).toBeLessThan(BOUNDS.maxX - 3);
      expect(bar.z).toBeGreaterThan(BOUNDS.minZ + 3);
      expect(bar.z).toBeLessThan(BOUNDS.maxZ - 3);
    }
  });

  it('spreads the bars over its depth', () => {
    const reach = bars.map((b) => Math.hypot(b.x - setup.eye[0], b.z - setup.eye[2]));
    expect(Math.max(...reach) - Math.min(...reach)).toBeGreaterThan(MONOGRAM_WORK.spread * 0.9);
  });

  it('shows long and large on a desktop and a phone on its side, off the road', () => {
    const work: Work = {
      x: setup.foot.x,
      z: setup.foot.z,
      baseY: MONOGRAM_WORK.baseY,
      height: MONOGRAM_WORK.height,
      width: monogramWidth(2, MONOGRAM_WORK.height),
      facing: anamorphFacing(setup),
    };
    expect(earnsItsPlace(sightline(work, DESKTOP_VIEW), SIGHT_MINIMUM.desktop)).toBe(true);
    expect(earnsItsPlace(sightline(work, LANDSCAPE_VIEW), SIGHT_MINIMUM.landscape)).toBe(true);
    expect(sightline(work, PHONE_VIEW).road).toBe(0);
  });

  /**
   * Seconds, at top speed, during which the chase camera of a window sees every bar within one
   * slat of its place, and of those, the seconds the whole picture is inside the frame.
   */
  function aligned(aspect: number): { seconds: number; whole: number } {
    const slot = MONOGRAM_WORK.height / GLYPH_ROWS / ANAMORPH.perCell;
    const width = monogramWidth(2, MONOGRAM_WORK.height);
    const facing = anamorphFacing(setup);
    const step = 1;
    let seconds = 0;
    let whole = 0;
    for (let d = -60; d <= 40; d += step) {
      const { position, target } = chaseCameraAt(MONOGRAM_WORK.at * trackLength + d, aspect);
      if (misalignment(bars, slats, setup, position).max >= slot) continue;
      seconds += step / CAR.maxSpeed;
      const inside = (
        [
          [-0.5, 0],
          [0.5, 0],
          [-0.5, 1],
          [0.5, 1],
        ] as const
      ).every(([u, v]) => {
        const p = projectPoint(position, target, CHASE.fovDeg, aspect, [
          setup.foot.x + Math.cos(facing) * u * width,
          MONOGRAM_WORK.baseY + v * MONOGRAM_WORK.height,
          setup.foot.z - Math.sin(facing) * u * width,
        ]);
        return p.ahead && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1;
      });
      if (inside) whole += step / CAR.maxSpeed;
    }
    return { seconds, whole };
  }

  it('stays lined up for over a second at top speed, on a desktop and on a phone', () => {
    const desktop = aligned(DESKTOP_VIEW.aspect);
    const phone = aligned(PHONE_VIEW.aspect);
    const landscape = aligned(LANDSCAPE_VIEW.aspect);
    expect(desktop.seconds).toBeGreaterThan(1.5);
    expect(phone.seconds).toBeGreaterThan(1.5);
    expect(landscape.seconds).toBeGreaterThan(1.5);
    // A wide window holds the whole picture all that time.
    expect(desktop.whole).toBeCloseTo(desktop.seconds, 5);
    expect(landscape.whole).toBeCloseTo(landscape.seconds, 5);
    // The camera pans as the straight curves, and a phone's frame is narrow: it holds the
    // whole picture for most of a second.
    expect(phone.whole).toBeGreaterThan(0.75);
    expect(phone.whole).toBeLessThan(phone.seconds);
  });
});

/** The bearing of one place from another: 0 toward +Z, growing toward +X. */
const bearing = (f: { x: number; z: number }, from: { x: number; z: number }): number =>
  Math.atan2(f.x - from.x, f.z - from.z);

describe('the fins', () => {
  const fins = finSpots();
  const front = fins.filter((f) => f.row === 0);
  const back = fins.filter((f) => f.row === 1);
  const near = { index: 0, distance: 0, along: 0 };

  it('stands two equal rows on grass outside the far sweep, clear of the tarmac and the boundary', () => {
    expect(front.length).toBeGreaterThan(40);
    expect(back).toHaveLength(front.length);
    for (const fin of fins) {
      nearestOnTrack(fin.x, fin.z, near);
      expect(near.distance - TRACK_HALF_WIDTH).toBeGreaterThanOrEqual(FINS.clear);
      expect(near.along / trackLength).toBeGreaterThan(0.45);
      expect(near.along / trackLength).toBeLessThan(0.68);
      expect(onPaved(fin.x, fin.z)).toBe(false);
      expect(fin.x).toBeGreaterThan(BOUNDS.minX + 3);
      expect(fin.z).toBeLessThan(BOUNDS.maxZ - 3);
      // Outside: further from the sweep's centre than the road is.
      const road = poseAt(near.along, { x: 0, z: 0, heading: 0 });
      expect(Math.hypot(fin.x - FINS.centre.x, fin.z - FINS.centre.z)).toBeGreaterThan(
        Math.hypot(road.x - FINS.centre.x, road.z - FINS.centre.z),
      );
    }
  });

  it('keeps away from the monogram', () => {
    const bars = anamorphBars(monogramSlats('NW', MONOGRAM_WORK.height), monogramSetup());
    for (const fin of fins) {
      for (const bar of bars) {
        expect(Math.hypot(bar.x - fin.x, bar.z - fin.z)).toBeGreaterThan(10);
      }
    }
  });

  it('puts each back blade behind a front one as seen from the centre, facing it', () => {
    front.forEach((f, i) => {
      const b = back[i]!;
      expect(bearing(b, FINS.centre)).toBeCloseTo(bearing(f, FINS.centre), 9);
      expect(Math.abs(wrapAngle(f.facing - bearing(f, FINS.centre)))).toBeCloseTo(Math.PI, 9);
      expect(b.width / FINS.radii[1]).toBeCloseTo(f.width / FINS.radii[0], 9);
    });
  });

  /** Which back blades the chase camera sees through the gaps of the front row, from a place on the lap. */
  function shown(along: number): boolean[] {
    const { position } = chaseCameraAt(along, DESKTOP_VIEW.aspect);
    const eye = { x: position[0], z: position[2] };
    return back.map((b) => {
      const at = bearing(b, eye);
      return !front.some((f) => {
        const half = (f.width / 2 / Math.hypot(f.x - eye.x, f.z - eye.z)) * 0.999;
        return Math.abs(wrapAngle(bearing(f, eye) - at)) < half;
      });
    });
  }

  it('shows the back row in bands from the road, and the bands move as the car does', () => {
    const along = 0.53 * trackLength;
    const here = shown(along);
    let edges = 0;
    for (let i = 1; i < here.length; i++) if (here[i] !== here[i - 1]) edges++;
    expect(edges).toBeGreaterThanOrEqual(4);
    expect(here.filter(Boolean).length).toBeGreaterThan(5);
    expect(here.filter((v) => !v).length).toBeGreaterThan(5);
    expect(shown(along + 3)).not.toEqual(here);
    // The same place gives the same bands: nothing moves on its own.
    expect(shown(along)).toEqual(here);
  });
});

const lap = (d: number) => ((d % trackLength) + trackLength) % trackLength;
/** The stretch of the lap a ramp covers: its slope and its back. */
const rampReach = (ramp: { lip: number }) => [ramp.lip - 5, ramp.lip + 1.5] as const;

const gapBetween = (a0: number, a1: number, b0: number, b1: number) => {
  // The smallest distance between two stretches of the lap, whichever way round.
  let gap = Infinity;
  for (const shift of [-trackLength, 0, trackLength]) {
    gap = Math.min(gap, Math.max(b0 + shift - a1, a0 - (b1 + shift)));
  }
  return gap;
};

describe('the year marks', () => {
  const years = CAREER.map((stop) => stop.start.slice(0, 4));
  const marks = yearMarkSpots(years);
  const near = { index: 0, distance: 0, along: 0 };
  it('has seven marks, one per role, each the role start year, in lap order', () => {
    expect(marks).toHaveLength(7);
    expect(marks.map((m) => m.year)).toEqual(years);
    for (let i = 1; i < marks.length; i++)
      expect(marks[i]!.from).toBeGreaterThan(marks[i - 1]!.from);
    const { length } = yearMarkSize();
    expect(marks[0]!.from).toBeGreaterThan(0);
    expect(marks[6]!.from + length).toBeLessThan(trackLength);
  });

  it('lies wholly on the tarmac, 8 m across, inside the edge lines', () => {
    for (const mark of marks) {
      expect(mark.cells.length).toBeGreaterThan(0);
      for (const c of mark.cells) {
        expect(c.left).toBeGreaterThanOrEqual(-YEAR_MARKS.across / 2 - 1e-9);
        expect(c.right).toBeLessThanOrEqual(YEAR_MARKS.across / 2 + 1e-9);
        for (const d of [c.near, c.far]) {
          const p = poseAt(mark.from + d, { x: 0, z: 0, heading: 0 });
          for (const across of [c.left, c.right]) {
            // The car's right at heading h is (−cos h, sin h).
            const x = p.x - Math.cos(p.heading) * across;
            const z = p.z + Math.sin(p.heading) * across;
            expect(nearestOnTrack(x, z, near).distance).toBeLessThan(TRACK_HALF_WIDTH - 1);
            expect(surfaceAt(x, z)).toBe('tarmac');
          }
        }
      }
    }
  });

  it('keeps 12 m from the start line, the grid slot, the arrow, the boost strip and the ramp', () => {
    const arrow = nearestOnTrack(
      (TRACK_ARROW_PATH[0]!.x + TRACK_ARROW_PATH[1]!.x) / 2,
      (TRACK_ARROW_PATH[0]!.z + TRACK_ARROW_PATH[1]!.z) / 2,
      { index: 0, distance: 0, along: 0 },
    ).along;
    const grid = nearestOnTrack(GRID_POSE.x, GRID_POSE.z, {
      index: 0,
      distance: 0,
      along: 0,
    }).along;
    const paint = [
      [0, 0.6, YEAR_MARKS.clear],
      [grid - 3, grid + 3, YEAR_MARKS.clear],
      [arrow - 3, arrow + 3, YEAR_MARKS.clear],
      ...BOOST_STRIPS.map(
        (strip, i) => [strip.from, strip.from + strip.length, BOOST_PLACES[i]!.clear] as const,
      ),
      // A ramp and a strip stand as far as their own `clear` (the boosted pair's is eased to 6 m).
      ...JUMP_RAMPS.map((ramp, i) => [...rampReach(ramp), JUMP_PLACES[i]!.clear] as const),
    ] as const;
    const { length } = yearMarkSize();
    for (const mark of marks) {
      for (const [a, b, clear] of paint) {
        expect(gapBetween(lap(mark.from), lap(mark.from) + length, a, b)).toBeGreaterThanOrEqual(
          clear,
        );
      }
    }
  });

  it('reads the right way up and left to right for a car driving the lap', () => {
    const [mark] = yearMarkSpots(['1234']);
    // Rows nearer the car are lower: in a 1 the foot is wide and the top is a narrow stem.
    const one = mark!.cells.filter(
      (c) => c.right <= -YEAR_MARKS.across / 2 + (YEAR_MARKS.across / 23) * 5 + 1e-9,
    );
    const foot = one.find((c) => c.near === 0)!;
    const top = one.find((c) => c.far === yearMarkSize().length)!;
    expect(foot.right - foot.left).toBeGreaterThan(top.right - top.left);
    // The first digit is on the driver's left, the last on the right.
    const centres = ['1', '2', '3', '4'].map((_, d) => {
      const lo = -YEAR_MARKS.across / 2 + d * (YEAR_MARKS.across / 23) * 6;
      const cells = mark!.cells.filter(
        (c) => c.left >= lo - 1e-9 && c.right <= lo + (YEAR_MARKS.across / 23) * 5 + 1e-9,
      );
      return cells.length;
    });
    expect(centres.every((n) => n > 0)).toBe(true);
    // A digit's cells are 3.5 times as long along the road as wide.
    const cell = yearMarkSize().cell;
    expect(cell / (YEAR_MARKS.across / 23)).toBeCloseTo(YEAR_MARKS.stretch);
  });
});

describe('the tunnel', () => {
  const frames = tunnelFrames();
  const near = { index: 0, distance: 0, along: 0 };

  it('has its frames evenly spaced along the top straight, none past 0.30 of the lap', () => {
    expect(frames).toHaveLength(TUNNEL.frames);
    const gap = frames[1]!.along - frames[0]!.along;
    frames.forEach((f, i) => {
      if (i > 0) expect(f.along - frames[i - 1]!.along).toBeCloseTo(gap, 6);
      expect(f.along / trackLength).toBeGreaterThanOrEqual(TUNNEL.from - 1e-9);
      expect(f.along / trackLength).toBeLessThanOrEqual(0.3 + 1e-9);
    });
    // Close enough to read as a tunnel: nearer than 4 m a frame.
    expect(gap).toBeLessThan(4);
  });

  it('stands every leg on grass, at least 2 m from the tarmac and off every paved shape', () => {
    for (const f of frames) {
      for (const side of [-1, 1]) {
        // The car's right at heading h is (−cos h, sin h).
        const x = f.x - Math.cos(f.heading) * f.half * side;
        const z = f.z + Math.sin(f.heading) * f.half * side;
        nearestOnTrack(x, z, near);
        expect(near.distance - TRACK_HALF_WIDTH).toBeGreaterThanOrEqual(TUNNEL.clear - 0.05);
        expect(onPaved(x, z)).toBe(false);
      }
    }
  });

  it('is square to the road and clear of the monogram’s bars', () => {
    const bars = anamorphBars(monogramSlats('NW', MONOGRAM_WORK.height), monogramSetup());
    for (const f of frames) {
      nearestOnTrack(f.x, f.z, near);
      expect(near.distance).toBeLessThan(0.05);
      for (const bar of bars) expect(Math.hypot(bar.x - f.x, bar.z - f.z)).toBeGreaterThan(8);
    }
  });
});

describe('the career tower', () => {
  const years = CAREER.map((stop) => stop.start.slice(0, 4));
  const slabs = towerSlabs(years);
  const near = { index: 0, distance: 0, along: 0 };
  const half = CAREER_TOWER.half;

  it('has a slab for each role, in lap order from the ground up, each the role’s start year', () => {
    expect(slabs).toHaveLength(7);
    expect(slabs.map((s) => s.year)).toEqual(years);
    for (let i = 1; i < slabs.length; i++)
      expect(slabs[i]!.baseY).toBeGreaterThan(slabs[i - 1]!.baseY);
    expect(CAREER_TOWER_HEIGHT).toBeCloseTo(24.6, 6);
  });

  it('widens by a metre a slab from 6 m and turns 12° from the one below', () => {
    slabs.forEach((s, i) => {
      expect(s.width).toBeCloseTo(6 + i, 9);
      if (i > 0) {
        const turn = (s.face - slabs[i - 1]!.face) % (Math.PI / 2);
        // Each slab's face is the nearest of four, so the turn is 12° or a quarter-turn away from it.
        const wrapped = Math.min(Math.abs(turn), Math.abs(Math.abs(turn) - Math.PI / 2));
        expect(wrapped).toBeCloseTo((12 * Math.PI) / 180, 6);
      }
      // A year of lit cubes that fits the slab's face and thickness.
      expect(s.cells.length).toBeGreaterThan(20);
      for (const c of s.cells) {
        expect(Math.abs(c.x) + s.cube / 2).toBeLessThanOrEqual(s.width / 2);
        expect(Math.abs(c.y) + s.cube / 2).toBeLessThan(1.5);
      }
    });
  });

  it('puts every year on the face that looks toward the run in', () => {
    const eye = chaseCameraAt(CAREER_TOWER.eyeAt * trackLength, DESKTOP_VIEW.aspect).position;
    for (const s of slabs) {
      const toward =
        Math.sin(s.face) * (eye[0] - CAREER_TOWER.x) + Math.cos(s.face) * (eye[2] - CAREER_TOWER.z);
      expect(toward).toBeGreaterThan(0);
    }
  });

  it('is solid as a box 12 m square, clear of the tarmac and of every place area and paved shape', () => {
    expect(COLLIDERS).toContain(SOLIDS.careerTower);
    expect(SOLIDS.careerTower).toMatchObject({ kind: 'box', halfX: half, halfZ: half });
    // The slabs above the collider's reach, turned, overhang it; they are over 10 m up.
    for (const s of slabs) {
      const reach = (s.width / 2) * (Math.abs(Math.cos(s.face)) + Math.abs(Math.sin(s.face)));
      if (reach > half) expect(s.baseY).toBeGreaterThan(5);
    }
    let edge = Infinity;
    for (const dx of [-half, 0, half]) {
      for (const dz of [-half, 0, half]) {
        edge = Math.min(
          edge,
          nearestOnTrack(CAREER_TOWER.x + dx, CAREER_TOWER.z + dz, near).distance -
            TRACK_HALF_WIDTH,
        );
        expect(onPaved(CAREER_TOWER.x + dx, CAREER_TOWER.z + dz)).toBe(false);
      }
    }
    expect(edge).toBeGreaterThanOrEqual(12);
    for (const box of PLACE_BOXES) {
      expect(Math.hypot(box.x - CAREER_TOWER.x, box.z - CAREER_TOWER.z)).toBeGreaterThan(half + 8);
    }
    for (const { shape } of PLACE_AREAS) {
      const gap =
        shape.kind === 'circle'
          ? Math.hypot(shape.x - CAREER_TOWER.x, shape.z - CAREER_TOWER.z) - shape.r
          : Math.hypot(
              Math.max(shape.minX - CAREER_TOWER.x, 0, CAREER_TOWER.x - shape.maxX),
              Math.max(shape.minZ - CAREER_TOWER.z, 0, CAREER_TOWER.z - shape.maxZ),
            );
      // The collider's corner reaches half × √2 from its middle.
      expect(gap).toBeGreaterThan(half * Math.SQRT2);
    }
    expect(CAREER_TOWER.x - half - 2.5).toBeGreaterThan(BOUNDS.minX);
    expect(CAREER_TOWER.z + half).toBeLessThan(BOUNDS.maxZ);
  });

  it('shows long and large to the chase camera at all three sizes, never over the road', () => {
    const work: Work = {
      x: CAREER_TOWER.x,
      z: CAREER_TOWER.z,
      baseY: 0,
      height: CAREER_TOWER_HEIGHT,
      width: 12,
    };
    for (const [view, minimum] of [
      [DESKTOP_VIEW, SIGHT_MINIMUM.desktop],
      [PHONE_VIEW, SIGHT_MINIMUM.phone],
      [LANDSCAPE_VIEW, SIGHT_MINIMUM.landscape],
    ] as const) {
      expect(earnsItsPlace(sightline(work, view), minimum)).toBe(true);
    }
  });
});

describe('the skill wall', () => {
  const wall = skillWallSpot();
  const near = { index: 0, distance: 0, along: 0 };
  const work: Work = {
    x: wall.x,
    z: wall.z,
    baseY: SKILL_WALL.baseY,
    height: SKILL_WALL_HEIGHT,
    width: SKILL_WALL.width,
    facing: wall.facing,
  };

  it('faces the track: a step along its facing brings it nearer the tarmac', () => {
    const before = nearestOnTrack(wall.x, wall.z, near).distance;
    const after = nearestOnTrack(
      wall.x + Math.sin(wall.facing) * 3,
      wall.z + Math.cos(wall.facing) * 3,
      near,
    ).distance;
    expect(after).toBeLessThan(before);
    expect(SKILL_WALL_HEIGHT).toBeCloseTo(13.5, 9);
  });

  it('stands on grass inside the boundary by 3 m and 8 m from the tarmac’s edge, with its posts', () => {
    for (const end of [wall.ends[0], wall.ends[1], { x: wall.x, z: wall.z }]) {
      expect(nearestOnTrack(end.x, end.z, near).distance - TRACK_HALF_WIDTH).toBeGreaterThanOrEqual(
        8,
      );
      expect(onPaved(end.x, end.z)).toBe(false);
      expect(end.x).toBeGreaterThan(BOUNDS.minX + 3);
      expect(end.x).toBeLessThan(BOUNDS.maxX - 3);
      expect(end.z).toBeGreaterThan(BOUNDS.minZ + 3);
      expect(end.z).toBeLessThan(BOUNDS.maxZ - 3);
    }
  });

  it('is seen long and large from the lap on a desktop and a phone on its side, and for over a second on a phone, off the road', () => {
    expect(earnsItsPlace(sightline(work, DESKTOP_VIEW), SIGHT_MINIMUM.desktop)).toBe(true);
    expect(earnsItsPlace(sightline(work, LANDSCAPE_VIEW), SIGHT_MINIMUM.landscape)).toBe(true);
    const phone = sightline(work, PHONE_VIEW);
    expect(phone.seconds).toBeGreaterThanOrEqual(1.2);
    expect(phone.road).toBe(0);
  });

  it('carries the skills whole and in order, in at most five lines that fit its width', () => {
    const names = boardSkills(SKILLS, Infinity);
    const lines = wallLines(names, SKILL_WALL_COLUMNS, SKILL_WALL.gap, SKILL_WALL.lines);
    const placed = lines.flat().map((n) => n.name);
    expect(lines.length).toBeGreaterThanOrEqual(3);
    expect(lines.length).toBeLessThanOrEqual(SKILL_WALL.lines);
    // A subsequence of the names, in order (names wider than the wall are left out).
    let from = 0;
    for (const name of placed) {
      from = names.indexOf(name, from) + 1;
      expect(from).toBeGreaterThan(0);
    }
    for (const line of lines) {
      for (const n of line) {
        expect(n.letters).toBe(n.name.length);
        expect(n.column).toBeGreaterThanOrEqual(0);
        expect(n.column + n.letters).toBeLessThanOrEqual(SKILL_WALL_COLUMNS + 1e-9);
      }
    }
  });
});

describe('the ramps', () => {
  const near = { index: 0, distance: 0, along: 0 };
  const years = CAREER.map((stop) => stop.start.slice(0, 4));
  const { length } = yearMarkSize();

  it('keeps every ramp its `clear` (12 m, or the 6 m of the boosted ramp) from the start line, the grid, the tunnel, the monogram eye, the year marks and every boost strip but the one before it', () => {
    const grid = nearestOnTrack(GRID_POSE.x, GRID_POSE.z, near).along;
    const keep = [
      [0, 0.6],
      [grid - 3, grid + 3],
      [TUNNEL.from * trackLength, TUNNEL.to * trackLength],
      [MONOGRAM_WORK.at * trackLength, MONOGRAM_WORK.at * trackLength],
      ...yearMarkSpots(years).map((mark) => [mark.from, mark.from + length] as const),
    ] as const;
    for (const [i, ramp] of JUMP_RAMPS.entries()) {
      const [a, b] = rampReach(ramp);
      const { clear } = JUMP_PLACES[i]!;
      for (const [from, to] of keep)
        expect(gapBetween(a, b, from, to)).toBeGreaterThanOrEqual(clear);
      for (const strip of BOOST_STRIPS) {
        const gap = gapBetween(a, b, strip.from, strip.from + strip.length);
        // A strip either stands clear of the ramp, or is the one just before it.
        const before = lap(a - (strip.from + strip.length)) < 3;
        expect(before ? gap >= 0 : gap >= 12).toBe(true);
      }
    }
  });

  it('meets the last ramp still boosted, takes it at tarmac speed, lands on tarmac and is down 15 m before the road turns', () => {
    const pose = { x: 0, z: 0, heading: 0 };
    const sim = createSim(WORLD, surfaceAt, GRID_POSE, JUMP_RAMPS, BOOST_STRIPS);
    const input: CarInput = { throttle: 0, steer: 0 };
    const ramp = JUMP_RAMPS[JUMP_RAMPS.length - 1]!;
    let launch: { boost: number; speed: number; along: number } | null = null;
    let landed: { along: number; surface: string } | null = null;
    let was = false;
    for (let t = 0; t < 40 && !landed; t += 1 / CAR.stepHz) {
      followTrack(sim.state, 1, input);
      advance(sim, input, 1 / CAR.stepHz);
      const { airborne } = sim.jump;
      if (!was && airborne && sim.ramp === ramp) {
        launch = { boost: sim.boost, speed: sim.state.speed, along: sim.nearest.along };
      }
      if (was && !airborne && launch && sim.ramp === ramp) {
        landed = { along: sim.nearest.along, surface: sim.surface };
      }
      was = airborne;
    }
    expect(launch!.boost).toBeGreaterThan(0.5);
    expect(launch!.speed).toBeGreaterThan(CAR.maxSpeed * 1.15);
    expect(landed!.surface).toBe('tarmac');
    const flown = lap(landed!.along - ramp.lip);
    // Straight to where it lands, and the next turn (0.12 rad in 10 m) is 15 m past that.
    for (let d = 0; d < flown + 15; d += 1) {
      const turn = poseAt(ramp.lip + d + 10, pose).heading - poseAt(ramp.lip + d, pose).heading;
      expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))).toBeLessThan(0.12);
    }
  });

  it('keeps every ramp out of the landing frame, and apart from the other ramps by a flight and its landing', () => {
    const pose = { x: 0, z: 0, heading: 0 };
    for (const ramp of JUMP_RAMPS) {
      poseAt(ramp.lip, pose);
      for (const aspect of [0.46, 0.6, 1.3, 1.78]) {
        const station = landingStation({ aspect });
        for (const z of [-5, 1.5]) {
          for (const side of [-5.5, 5.5]) {
            const x = pose.x + Math.cos(pose.heading) * side + Math.sin(pose.heading) * z;
            const y = pose.z - Math.sin(pose.heading) * side + Math.cos(pose.heading) * z;
            const p = projectPoint(station.position, station.target, 50, aspect, [x, 0.2, y]);
            expect(p.ahead && Math.abs(p.x) < 1 && Math.abs(p.y) < 1).toBe(false);
          }
        }
      }
    }
    for (const [i, a] of JUMP_RAMPS.entries()) {
      for (const b of JUMP_RAMPS.slice(i + 1)) {
        const [a0, a1] = rampReach(a);
        const [b0, b1] = rampReach(b);
        expect(gapBetween(a0, a1, b0, b1)).toBeGreaterThan(40);
      }
    }
  });
});
