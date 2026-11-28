import { describe, expect, it } from 'vitest';
import { CAR } from './car.ts';
import {
  BAY_COUNT,
  BOUNDS,
  COLLIDERS,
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
  it('are the garage, six bays, the tower, the grandstand and two gantry posts', () => {
    expect(COLLIDERS).toHaveLength(1 + BAY_COUNT + 1 + 1 + 2);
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
      const c = COLLIDERS[1 + i]!;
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
    expect(PLACE_BOXES[0]).toMatchObject({ x: 90, z: -3, heading: Math.PI / 2 });
    expect(PLACE_BOXES[1]).toMatchObject({ x: 18, z: -28, heading: -Math.PI / 2 });
    expect(PLACE_BOXES.at(-1)).toMatchObject({ x: -63, z: 12, heading: -Math.PI / 2 });
  });

  it('put each bay box 13.5 m out from the middle, facing away from it', () => {
    for (let i = 0; i < BAY_COUNT; i++) {
      const b = PLACE_BOXES[2 + i]!;
      expect(b.bay).toBe(i);
      const dx = b.x - PADDOCK.x;
      const dz = b.z - PADDOCK.z;
      expect(Math.hypot(dx, dz)).toBeCloseTo(13.5, 5);
      // Heading 0 faces +Z and grows toward +X, so facing is (sin h, cos h).
      expect(Math.sin(b.heading) * dx + Math.cos(b.heading) * dz).toBeCloseTo(13.5, 5);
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
