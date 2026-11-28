import { describe, expect, it } from 'vitest';
import {
  GRID,
  SAMPLES_PER_SPAN,
  TRACK,
  TRACK_HALF_WIDTH,
  TRACK_POINTS,
  nearestOnTrack,
  poseAt,
  trackLength,
  trackOutline,
  type TrackNearest,
  type TrackPose,
} from './track.ts';

const COUNT = TRACK.count;
const x = (i: number) => TRACK.xz[(((i % COUNT) + COUNT) % COUNT) * 2]!;
const z = (i: number) => TRACK.xz[(((i % COUNT) + COUNT) % COUNT) * 2 + 1]!;
const pose = (): TrackPose => ({ x: 0, z: 0, heading: 0 });
const nearest = (): TrackNearest => ({ index: 0, distance: 0, along: 0 });

/** The smallest turn between two headings, in radians. */
const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** Radius of the circle through sample `i` and the samples `apart` before and after it. */
function radiusAt(i: number, apart: number): number {
  const ax = x(i - apart);
  const az = z(i - apart);
  const bx = x(i);
  const bz = z(i);
  const cx = x(i + apart);
  const cz = z(i + apart);
  const ab = Math.hypot(bx - ax, bz - az);
  const bc = Math.hypot(cx - bx, cz - bz);
  const ca = Math.hypot(ax - cx, az - cz);
  const twiceArea = Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax));
  return twiceArea < 1e-9 ? Infinity : (ab * bc * ca) / (2 * twiceArea);
}

/** The smallest radius among the samples within `within` metres of a point. */
function tightestNear(px: number, pz: number, within: number, apart: number): number {
  let best = Infinity;
  for (let i = 0; i < COUNT; i++) {
    if (Math.hypot(x(i) - px, z(i) - pz) <= within) best = Math.min(best, radiusAt(i, apart));
  }
  return best;
}

/**
 * The radius of a corner as the checked number measures it: through three samples three apart,
 * about 2.8 m of track either side. A corner is felt over a few metres, not at one point.
 */
const CORNER_SPAN = 3;

describe('the track samples', () => {
  it('has 40 samples for each of the fifteen spans', () => {
    expect(TRACK_POINTS).toHaveLength(15);
    expect(COUNT).toBe(TRACK_POINTS.length * SAMPLES_PER_SPAN);
    expect(COUNT).toBe(600);
    expect(TRACK.xz).toHaveLength(COUNT * 2);
    expect(TRACK.heading).toHaveLength(COUNT);
    expect(TRACK.cumulative).toHaveLength(COUNT + 1);
  });

  it('passes through every control point', () => {
    const out = nearest();
    for (const [px, pz] of TRACK_POINTS) {
      expect(nearestOnTrack(px, pz, out).distance).toBeLessThan(0.01);
    }
  });

  it('starts at the start line, the sample nearest (70, 30)', () => {
    const fromStart = Math.hypot(x(0) - 70, z(0) - 30);
    for (let i = 1; i < COUNT; i++) {
      expect(Math.hypot(x(i) - 70, z(i) - 30)).toBeGreaterThanOrEqual(fromStart);
    }
    expect(fromStart).toBeLessThan(1);
    expect(TRACK.cumulative[0]).toBe(0);
  });

  it('is evenly enough sampled to stand in for the curve', () => {
    for (let i = 0; i < COUNT; i++) {
      const step = Math.hypot(x(i + 1) - x(i), z(i + 1) - z(i));
      expect(step).toBeGreaterThan(0.3);
      expect(step).toBeLessThan(1.6);
    }
  });
});

describe('the numbers checked before the plan was written', () => {
  it('is 569 m round', () => {
    expect(Math.abs(trackLength - 569)).toBeLessThanOrEqual(2);
    expect(TRACK.cumulative[COUNT]).toBeCloseTo(trackLength, 3);
  });

  it('has a tightest corner of 13.5 m radius, near (33, 78) and (−15, 40)', () => {
    let smallest = Infinity;
    for (let i = 0; i < COUNT; i++) smallest = Math.min(smallest, radiusAt(i, CORNER_SPAN));
    expect(Math.abs(smallest - 13.5)).toBeLessThanOrEqual(1);
    expect(Math.abs(tightestNear(33, 78, 6, CORNER_SPAN) - 13.5)).toBeLessThanOrEqual(1);
    expect(Math.abs(tightestNear(-15, 40, 6, CORNER_SPAN) - 13.5)).toBeLessThanOrEqual(1);
  });

  it('is sharper for a moment at those two corners, but never folds the ribbon', () => {
    // Between neighbouring samples the curve pinches to about 11.4 m as it passes the control
    // point (10.3 m on the exact curve). The inside edge is 5.5 m in, so it still has room.
    let sharpest = Infinity;
    for (let i = 0; i < COUNT; i++) sharpest = Math.min(sharpest, radiusAt(i, 1));
    expect(sharpest).toBeGreaterThan(11);
    expect(sharpest).toBeLessThan(12);
    expect(sharpest - TRACK_HALF_WIDTH).toBeGreaterThan(5);
  });

  it('never comes within 37 m of another part of itself, so the ribbon cannot overlap', () => {
    let closest = Infinity;
    for (let i = 0; i < COUNT; i++) {
      for (let j = i + 1; j < COUNT; j++) {
        const along = TRACK.cumulative[j]! - TRACK.cumulative[i]!;
        if (Math.min(along, trackLength - along) <= 45) continue;
        closest = Math.min(closest, Math.hypot(x(i) - x(j), z(i) - z(j)));
      }
    }
    expect(Math.abs(closest - 37)).toBeLessThanOrEqual(1.5);
    expect(closest).toBeGreaterThan(2 * TRACK_HALF_WIDTH);
  });

  it('spans x −96 to 71 and z −93 to 80', () => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < COUNT; i++) {
      minX = Math.min(minX, x(i));
      maxX = Math.max(maxX, x(i));
      minZ = Math.min(minZ, z(i));
      maxZ = Math.max(maxZ, z(i));
    }
    expect(Math.abs(minX - -96)).toBeLessThanOrEqual(1);
    expect(Math.abs(maxX - 71)).toBeLessThanOrEqual(1);
    expect(Math.abs(minZ - -93)).toBeLessThanOrEqual(1);
    expect(Math.abs(maxZ - 80)).toBeLessThanOrEqual(1);
  });
});

describe('poseAt', () => {
  it('is the start line at 0 and again after a whole lap', () => {
    const a = poseAt(0, pose());
    expect(a.x).toBeCloseTo(x(0), 4);
    expect(a.z).toBeCloseTo(z(0), 4);
    const b = poseAt(trackLength, pose());
    expect(b.x).toBeCloseTo(a.x, 3);
    expect(b.z).toBeCloseTo(a.z, 3);
    const c = poseAt(3 * trackLength + 100, pose());
    const d = poseAt(100, pose());
    expect(c.x).toBeCloseTo(d.x, 2);
    expect(c.z).toBeCloseTo(d.z, 2);
  });

  it('takes a negative distance as that far before the start line', () => {
    const before = poseAt(-8, pose());
    const same = poseAt(trackLength - 8, pose());
    expect(before.x).toBeCloseTo(same.x, 3);
    expect(before.z).toBeCloseTo(same.z, 3);
    expect(before.z).toBeGreaterThan(z(0));
  });

  it('writes into the object it is given and returns it', () => {
    const out = pose();
    expect(poseAt(10, out)).toBe(out);
  });

  it('moves a metre for a metre, all the way round', () => {
    const a = pose();
    const b = pose();
    for (let d = 0; d < trackLength; d += 7.3) {
      poseAt(d, a);
      poseAt(d + 1, b);
      const moved = Math.hypot(b.x - a.x, b.z - a.z);
      expect(moved).toBeGreaterThan(0.97);
      expect(moved).toBeLessThanOrEqual(1.0001);
    }
  });

  it('gives a heading that points along the lap: 0 faces +Z and it grows toward +X', () => {
    const a = pose();
    const b = pose();
    for (let d = 0; d < trackLength; d += 3.1) {
      poseAt(d, a);
      poseAt(d + 0.5, b);
      const along = Math.atan2(b.x - a.x, b.z - a.z);
      expect(turn(a.heading, along)).toBeLessThan(0.05);
      expect(a.heading).toBeGreaterThan(-Math.PI);
      expect(a.heading).toBeLessThanOrEqual(Math.PI);
    }
  });

  it('turns smoothly, with no jump where the heading wraps', () => {
    const a = pose();
    const b = pose();
    for (let d = 0; d < trackLength; d += 0.25) {
      poseAt(d, a);
      poseAt(d + 0.25, b);
      // A quarter of a metre round the tightest corner (13.5 m) turns 0.0185 rad.
      expect(turn(a.heading, b.heading)).toBeLessThan(0.025);
    }
  });
});

describe('the grid', () => {
  it('is 8 m before the start line on the main straight, facing −Z', () => {
    expect(GRID.x).toBeCloseTo(70, 0);
    expect(GRID.z).toBeCloseTo(z(0) + 8, 0);
    // The straight is still easing out of the last corner here, so the tangent is about 5° off −Z.
    expect(turn(GRID.heading, Math.PI)).toBeLessThan(0.12);
    // Forward is (sin h, cos h): toward the start line.
    expect(Math.cos(GRID.heading)).toBeLessThan(-0.99);
  });
});

describe('nearestOnTrack', () => {
  it('finds a sample it is given, at no distance', () => {
    const out = nearest();
    for (const i of [0, 1, 137, 300, 599]) {
      const found = nearestOnTrack(x(i), z(i), out);
      expect(found).toBe(out);
      expect(found.index).toBe(i);
      expect(found.distance).toBeLessThan(1e-4);
      expect(found.along).toBeCloseTo(TRACK.cumulative[i]!, 2);
    }
  });

  it('measures how far a point is from the centre line, to either side', () => {
    const p = pose();
    const out = nearest();
    for (let d = 2; d < trackLength; d += 11.7) {
      poseAt(d, p);
      for (const side of [-4, 3]) {
        // The car's right at heading h is (−cos h, sin h).
        const px = p.x - Math.cos(p.heading) * side;
        const pz = p.z + Math.sin(p.heading) * side;
        const found = nearestOnTrack(px, pz, out);
        expect(found.distance).toBeGreaterThan(Math.abs(side) - 0.05);
        expect(found.distance).toBeLessThanOrEqual(Math.abs(side) + 1e-6);
        const gap = Math.abs(found.along - d);
        expect(Math.min(gap, trackLength - gap)).toBeLessThan(0.5);
      }
    }
  });

  it('measures to the line between samples, not only to the samples', () => {
    const out = nearest();
    const mx = (x(10) + x(11)) / 2;
    const mz = (z(10) + z(11)) / 2;
    expect(nearestOnTrack(mx, mz, out).distance).toBeLessThan(1e-3);
    expect(out.along).toBeGreaterThan(TRACK.cumulative[10]!);
    expect(out.along).toBeLessThan(TRACK.cumulative[11]!);
  });

  it('answers for a point far from the track', () => {
    const found = nearestOnTrack(0, 0, nearest());
    expect(found.distance).toBeGreaterThan(30);
    expect(found.along).toBeGreaterThanOrEqual(0);
    expect(found.along).toBeLessThan(trackLength);
  });
});

describe('trackOutline', () => {
  it('is one closed SVG path through every sample, x across and z down', () => {
    const d = trackOutline();
    expect(d.startsWith(`M${x(0).toFixed(1)} ${z(0).toFixed(1)}`)).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    expect(d.match(/L/g)).toHaveLength(COUNT - 1);
    expect(d).not.toMatch(/NaN|e-/);
    expect(trackOutline()).toBe(d);
  });
});
