import { describe, expect, it } from 'vitest';
import {
  ANAMORPH,
  anamorphBars,
  anamorphFacing,
  misalignment,
  monogramSlats,
  monogramWidth,
} from './anamorph.ts';
import { BAY_BOARD_AT } from './bay.ts';
import { CAR, wrapAngle, type CarInput } from './car.ts';
import { followTrack } from './driver.ts';
import { JUMP } from './jump.ts';
import { DRIVE, LANDING as LANDING_ROUTE, formatRoute, type Known, type Route } from './route.ts';
import { SIGN } from './layout.ts';
import { TOWER_PARTS } from './tower.ts';
import { CHASE } from './chase.ts';
import { GLYPH_ROWS, signHeight, signWidth } from './glyphs.ts';
import { advance, createSim } from './sim.ts';
import {
  BAY_COUNT,
  bayPlacement,
  BOUNDS,
  COLLIDERS,
  GARAGE,
  SOLIDS,
  WORLD,
  boxFor,
  boxIndexFor,
  zoneAt,
  zoneIndexAt,
  FASCIA,
  NAME_WALL,
  NO_INSET,
  STATION_FOV_DEG,
  TOWER,
  landingStation,
  landingLean,
  landingCardInset,
  LANDING_LEAN,
  GANTRY_LAMPS_HALF,
  GANTRY_LAMPS_Y,
  dockInset,
  panelInset,
  stationFor,
  type Station,
  type StationContext,
  type Vec3,
  GANTRY,
  GRID_POSE,
  OTHER_CARS,
  otherSlot,
  PADDOCK,
  PAVED,
  isWet,
  PLACE_BOXES,
  START_POSE,
  PADDOCK_AREA,
  PLACE_AREAS,
  areaIndexAt,
  bayAngle,
  onPaved,
  surfaceAt,
  BOOST_STRIPS,
  JUMP_PLACES,
  JUMP_RAMPS,
  ARRIVE,
  LEAVE,
  arrivalDelay,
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
  gateSpot,
  CAREER_TOWER,
  CAREER_TOWER_HEIGHT,
  towerSlabs,
  towerYears,
  SKILL_WALL,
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
import { TRACK, TRACK_HALF_WIDTH, nearestOnTrack, poseAt, trackLength } from './track.ts';

const nearest = () => ({ index: 0, distance: 0, along: 0 });

const fromSign = (x: number, z: number) => Math.hypot(x - SIGN.x, z - SIGN.z);

describe('the ground', () => {
  it('is tarmac on the grid, on the track and on the pads, and grass elsewhere', () => {
    expect(surfaceAt(GRID_POSE.x, GRID_POSE.z)).toBe('tarmac');
    expect(surfaceAt(0, 0)).toBe('grass');
    expect(surfaceAt(PAVED.pad.x, PAVED.pad.z)).toBe('tarmac');
    expect(surfaceAt(PAVED.towerPad.x, PAVED.towerPad.z)).toBe('tarmac');
    expect(surfaceAt(86, -3)).toBe('tarmac');
    expect(surfaceAt(-110, -90)).toBe('grass');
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

  it('keeps the round pads 6 m clear of the center line, except where a link joins them', () => {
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
});

/** Whether a circle of radius `margin` at a point touches any collider. */
const overlaps = (x: number, z: number, margin: number) =>
  COLLIDERS.some((c) =>
    c.kind === 'circle'
      ? Math.hypot(x - c.x, z - c.z) < c.r + margin
      : Math.abs(x - c.x) < c.halfX + margin && Math.abs(z - c.z) < c.halfZ + margin,
  );

describe('the colliders', () => {
  it('leave the whole racing line clear', () => {
    for (let i = 0; i < TRACK.count; i++) {
      // The car's circle anywhere within 4 m of the center line touches nothing.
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
  it('are wholly on tarmac and clear of every solid thing', () => {
    // The parking spot and a margin round it, 2.8 m each way from its center.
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
  /** Three windows, as CSS pixels: a phone (0.46), square (1) and wide (16/9). */
  const WINDOWS: readonly (readonly [number, number])[] = [
    [375, 812],
    [800, 800],
    [1280, 720],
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
      // Up to just short of the subject's center, which may lie on its own wall.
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

  it("shows every bay's name board in the projects overview, at every window", () => {
    for (const [w, h] of WINDOWS) {
      const c = ctxFor(w, h);
      const s = stationFor({ space: 'projects', project: null }, c);
      for (let i = 0; i < BAY_COUNT; i++) {
        const { position, rotationY } = bayPlacement(i);
        const [, y, out] = BAY_BOARD_AT;
        // The lettering of the longest title is under 4 m wide.
        for (const side of [-2, 2]) {
          const p: Vec3 = [
            position[0] + side * Math.cos(rotationY) + out * Math.sin(rotationY),
            y,
            position[2] - side * Math.sin(rotationY) + out * Math.cos(rotationY),
          ];
          const v = projectPoint(s.position, s.target, STATION_FOV_DEG, c.aspect, p);
          expect(v.ahead && Math.abs(v.x) < 1 && Math.abs(v.y) < 1, `bay ${i}, ${w} × ${h}`).toBe(
            true,
          );
        }
      }
    }
  });

  it('stands the contact view above the cabin, further from the name sign than the tower', () => {
    const s = stationFor({ space: 'contact' }, { ...ctxFor(1280, 720), inset: NO_INSET });
    expect(s.position[1]).toBeGreaterThan(TOWER_PARTS.cabin.y);
    expect(fromSign(s.position[0], s.position[2])).toBeGreaterThan(fromSign(TOWER.x, TOWER.z));
  });

  it('stands the AI cars on the grid behind the strip and the ramp, out of the resting frame', () => {
    const near = { index: 0, distance: 0, along: 0 };
    const slots = OTHER_CARS.slots.map((_, i) => otherSlot(i, { x: 0, z: 0, heading: 0 }));
    // A car's body reaches this far ahead of and behind its center, and this far to each side.
    const reach = 2.5;
    const half = 1;
    slots.forEach((p, i) => {
      const across = [-Math.cos(p.heading), Math.sin(p.heading)] as const;
      for (const s of [-half, half])
        expect(surfaceAt(p.x + across[0] * s, p.z + across[1] * s, near), `slot ${i}`).toBe(
          'tarmac',
        );
      const along = nearestOnTrack(p.x, p.z, near).along;
      const clear = (from: number, to: number) => along + reach < from || along - reach > to;
      for (const strip of BOOST_STRIPS)
        expect(clear(strip.from, strip.from + strip.length), `slot ${i}`).toBe(true);
      for (const ramp of JUMP_RAMPS)
        expect(clear(ramp.lip - JUMP.rise, ramp.lip + JUMP.fall), `slot ${i}`).toBe(true);
      for (const aspect of [0.46, 16 / 9]) {
        const s = landingStation({ aspect });
        for (const y of [0.3, 1.2])
          expect(inFree(s, aspect, [p.x, y, p.z]), `slot ${i} at ${aspect}`).toBe(false);
      }
      for (let j = i + 1; j < slots.length; j++)
        expect(Math.hypot(p.x - slots[j]!.x, p.z - slots[j]!.z)).toBeGreaterThanOrEqual(2.5);
    });
  });

  it('shows the car, the seven lamps and the whole name on the landing, at every window', () => {
    // The widest name the sign is checked for: two lines, the longer of nine letters.
    const lines = ['XXXXXX', 'XXXXXXXXX'];
    const halfName = signWidth(lines) / 2;
    const nameTop = SIGN.baseY + signHeight(lines);
    const across = [Math.cos(GANTRY.heading), -Math.sin(GANTRY.heading)] as const;
    for (const [w, h] of WINDOWS) {
      const c = ctxFor(w, h);
      const s = landingStation(c);
      const seen = (p: Vec3) => expect(inFree(s, c.aspect, p), `${w} × ${h}: ${p}`).toBe(true);
      // The car (it reaches about 2.2 m from its center and 1 m to each side): its corners and top.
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

  it('leans the landing toward each destination, with the eye within a meter', () => {
    for (const [w, h] of WINDOWS) {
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

describe('the wet ground', () => {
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
describe('leaving and returning', () => {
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
  it('counts the time already passed, and waits for nothing once it is over', () => {
    const wait = LEAVE.contact.seconds - ARRIVE.panel;
    expect(arrivalDelay('landing', 'contact', 1)).toBeCloseTo(wait - 1);
    expect(arrivalDelay('landing', 'contact', wait)).toBeNull();
    expect(arrivalDelay('career', 'landing', LEAVE.back)).toBeNull();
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
    // The camera trails the car, so it is a little before `at` and near the center line.
    expect(near.along / trackLength).toBeGreaterThan(MONOGRAM_WORK.at - 0.03);
    expect(near.along / trackLength).toBeLessThan(MONOGRAM_WORK.at);
    expect(setup.foot.x).toBeLessThan(-60);
    expect(setup.foot.z).toBeLessThan(-20);
    expect(Math.hypot(setup.foot.x - setup.eye[0], setup.foot.z - setup.eye[2])).toBeCloseTo(
      MONOGRAM_WORK.distance,
      5,
    );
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
      // Outside: further from the sweep's center than the road is.
      const road = poseAt(near.along, { x: 0, z: 0, heading: 0 });
      expect(Math.hypot(fin.x - FINS.center.x, fin.z - FINS.center.z)).toBeGreaterThan(
        Math.hypot(road.x - FINS.center.x, road.z - FINS.center.z),
      );
    }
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

describe('the tunnel', () => {
  const frames = tunnelFrames();
  const near = { index: 0, distance: 0, along: 0 };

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
});

describe('the career tower', () => {
  const slabs = towerSlabs(towerYears());

  it('carries the software career, 2020 to 2026, one year a slab from the ground up', () => {
    expect(slabs.map((s) => s.year)).toEqual([
      '2020',
      '2021',
      '2022',
      '2023',
      '2024',
      '2025',
      '2026',
    ]);
  });
  const near = { index: 0, distance: 0, along: 0 };
  const half = CAREER_TOWER.half;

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
  const work: Work = {
    x: wall.x,
    z: wall.z,
    baseY: SKILL_WALL.baseY,
    height: SKILL_WALL_HEIGHT,
    width: SKILL_WALL.width,
    facing: wall.facing,
  };

  it('is seen long and large from the lap on a desktop and a phone on its side, and for over a second on a phone, off the road', () => {
    expect(earnsItsPlace(sightline(work, DESKTOP_VIEW), SIGHT_MINIMUM.desktop)).toBe(true);
    expect(earnsItsPlace(sightline(work, LANDSCAPE_VIEW), SIGHT_MINIMUM.landscape)).toBe(true);
    const phone = sightline(work, PHONE_VIEW);
    expect(phone.seconds).toBeGreaterThanOrEqual(1.2);
    expect(phone.road).toBe(0);
  });
});

describe('the ramps', () => {
  const near = { index: 0, distance: 0, along: 0 };

  it('keeps every ramp its `clear` (12 m, or less where its place says so) from the start line, the grid, the tunnel, the monogram eye and every boost strip but the one before it', () => {
    const grid = nearestOnTrack(GRID_POSE.x, GRID_POSE.z, near).along;
    const keep = [
      [0, 0.6],
      [grid - 3, grid + 3],
      [TUNNEL.from * trackLength, TUNNEL.to * trackLength],
      [MONOGRAM_WORK.at * trackLength, MONOGRAM_WORK.at * trackLength],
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

  it('meets the boosted ramp (the second) still boosted, takes it at tarmac speed, lands on tarmac and is down 15 m before the road turns', () => {
    const pose = { x: 0, z: 0, heading: 0 };
    const sim = createSim(WORLD, surfaceAt, GRID_POSE, JUMP_RAMPS, BOOST_STRIPS);
    const input: CarInput = { throttle: 0, steer: 0 };
    const ramp = JUMP_RAMPS[1]!;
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
    // It is down before the next ramp's slope (the one flagged `inLanding`, just past the line).
    expect(lap(landed!.along)).toBeLessThan(rampReach(JUMP_RAMPS[2]!)[0]);
    const flown = lap(landed!.along - ramp.lip);
    // Straight to where it lands, and the next turn (0.12 rad in 10 m) is 15 m past that.
    for (let d = 0; d < flown + 15; d += 1) {
      const turn = poseAt(ramp.lip + d + 10, pose).heading - poseAt(ramp.lip + d, pose).heading;
      expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))).toBeLessThan(0.12);
    }
  });

  it('keeps every ramp out of the landing frame, and apart from the other ramps by a flight and its landing, except the one flagged `inLanding`', () => {
    const pose = { x: 0, z: 0, heading: 0 };
    for (const [i, ramp] of JUMP_RAMPS.entries()) {
      // The place's `inLanding` waives this rule for that ramp only.
      if (JUMP_PLACES[i]!.inLanding) continue;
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
      for (const [k, b] of JUMP_RAMPS.entries()) {
        if (k <= i || JUMP_PLACES[k]!.inLanding) continue;
        const [a0, a1] = rampReach(a);
        const [b0, b1] = rampReach(b);
        expect(gapBetween(a0, a1, b0, b1)).toBeGreaterThan(40);
      }
    }
  });
});
