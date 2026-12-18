import { describe, expect, it } from 'vitest';
import {
  TRACK,
  TRACK_HALF_WIDTH,
  TRACK_POINTS,
  lateralOf,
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

describe('the track samples', () => {
  it('passes through every control point', () => {
    const out = nearest();
    for (const [px, pz] of TRACK_POINTS) {
      expect(nearestOnTrack(px, pz, out).distance).toBeLessThan(0.01);
    }
  });
});

describe('the numbers checked before the plan was written', () => {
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
describe('nearestOnTrack', () => {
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

describe('lateralOf', () => {
  it('is positive on the +X side of the main straight, the apron side', () => {
    const p = poseAt(trackLength * 0.02, pose());
    expect(turn(p.heading, Math.PI)).toBeLessThan(0.3);
    const n = nearest();
    for (const side of [3, -3]) {
      const px = p.x + side;
      nearestOnTrack(px, p.z, n);
      const lat = lateralOf(px, p.z, n);
      expect(Math.sign(lat)).toBe(Math.sign(side));
      expect(Math.abs(lat)).toBeGreaterThan(2.5);
    }
  });
});
