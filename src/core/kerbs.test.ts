import { describe, expect, it } from 'vitest';
import { KERB_OFFSET, kerbPieces, kerbRuns } from './kerbs.ts';
import { COLLIDERS, onPaved } from './layout.ts';
import { nearestOnTrack, poseAt, trackLength, TRACK_HALF_WIDTH } from './track.ts';

const pieces = kerbPieces();
const near = { index: 0, distance: 0, along: 0 };
const pose = { x: 0, z: 0, heading: 0 };
describe('which stretches get a curb', () => {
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

describe('the curb blocks', () => {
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
});
