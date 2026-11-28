import { describe, expect, it } from 'vitest';
import { KERB, KERB_OFFSET, curvatureAt, kerbPieces, kerbRuns, kerbSideAt } from './kerbs.ts';
import { COLLIDERS, onPaved } from './layout.ts';
import { nearestOnTrack, poseAt, trackLength, TRACK_HALF_WIDTH } from './track.ts';

const pieces = kerbPieces();
const near = { index: 0, distance: 0, along: 0 };
const pose = { x: 0, z: 0, heading: 0 };

describe('curvature', () => {
  it('is near zero on the main straight and tight at the two hairpins', () => {
    expect(Math.abs(curvatureAt(20))).toBeLessThan(1 / 200);
    // The apexes near (33, 78) and (−15, 40).
    for (const [x, z] of [
      [33, 78],
      [-15, 40],
    ] as const) {
      const at = nearestOnTrack(x, z, near).along;
      expect(Math.abs(curvatureAt(at))).toBeGreaterThan(1 / 15);
    }
  });

  it('is positive turning left (the heading grows) and negative turning right', () => {
    for (let d = 0; d < trackLength; d += 5) {
      const k = curvatureAt(d);
      if (Math.abs(k) < 1 / KERB.maxRadius) continue;
      const before = poseAt(d - 1, { ...pose }).heading;
      const after = poseAt(d + 1, { ...pose }).heading;
      const turn = Math.atan2(Math.sin(after - before), Math.cos(after - before));
      expect(Math.sign(turn)).toBe(Math.sign(k));
    }
  });
});

describe('which stretches get a kerb', () => {
  it('none on a straight or a gentle bend, the inside on a tight corner', () => {
    expect(kerbSideAt(20)).toBeNull();
    for (let d = 0; d < trackLength; d += 1) {
      const side = kerbSideAt(d);
      const k = curvatureAt(d);
      if (Math.abs(k) < 1 / KERB.maxRadius) expect(side).toBeNull();
      else expect(side).toBe(k > 0 ? 'left' : 'right');
    }
  });

  it('marks both hairpins, and every run is one side only', () => {
    const runs = kerbRuns();
    const hairpins = [
      [33, 78, 'left'],
      [-15, 40, 'right'],
    ] as const;
    for (const [x, z, side] of hairpins) {
      const at = nearestOnTrack(x, z, near).along;
      const run = runs.find((r) => {
        const d = at < r.from ? at + trackLength : at;
        return d >= r.from && d <= r.to;
      });
      expect(run?.side).toBe(side);
    }
  });
});

describe('the kerb blocks', () => {
  it('announce at least eight corners round the lap', () => {
    let corners = 1;
    for (let i = 1; i < pieces.length; i++) {
      const a = pieces[i - 1]!;
      const b = pieces[i]!;
      if (Math.hypot(b.x - a.x, b.z - a.z) > KERB.length * 2) corners++;
    }
    expect(corners).toBeGreaterThanOrEqual(8);
  });

  it('sit just outside the tarmac, on the inside of their corner', () => {
    for (const p of pieces) {
      nearestOnTrack(p.x, p.z, near);
      expect(near.distance).toBeGreaterThan(TRACK_HALF_WIDTH);
      expect(near.distance).toBeLessThan(KERB_OFFSET + 0.2);
      poseAt(near.along, pose);
      // Left of the direction of travel is (cos h, −sin h).
      const left =
        (p.x - pose.x) * Math.cos(pose.heading) - (p.z - pose.z) * Math.sin(pose.heading);
      expect(left > 0 ? 'left' : 'right').toBe(p.side);
    }
  });

  it('lie end to end along the edge, alternating red and white', () => {
    for (let i = 1; i < pieces.length; i++) {
      const a = pieces[i - 1]!;
      const b = pieces[i]!;
      const gap = Math.hypot(b.x - a.x, b.z - a.z);
      if (gap > KERB.length * 2) {
        expect(b.colour).toBe(0);
        continue;
      }
      expect(gap).toBeGreaterThan(KERB.length * 0.9);
      expect(gap).toBeLessThan(KERB.length * 1.1);
      expect(b.colour).not.toBe(a.colour);
      // Laid along the edge: each block points toward the next.
      const along = Math.atan2(b.x - a.x, b.z - a.z);
      expect(
        Math.abs(Math.atan2(Math.sin(along - a.heading), Math.cos(along - a.heading))),
      ).toBeLessThan(0.3);
    }
  });

  it('stand clear of every solid thing', () => {
    for (const p of pieces) {
      for (const c of COLLIDERS) {
        if (c.kind === 'circle') expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeGreaterThan(c.r + 1);
        else {
          const inside = Math.abs(p.x - c.x) < c.halfX + 1 && Math.abs(p.z - c.z) < c.halfZ + 1;
          expect(inside).toBe(false);
        }
      }
    }
  });

  it('leave the mouth of every link road clear', () => {
    for (const p of pieces) expect(onPaved(p.x, p.z), `${p.x}, ${p.z}`).toBe(false);
  });

  it('are the same every time', () => {
    expect(kerbPieces()).toEqual(pieces);
  });
});
